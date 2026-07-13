import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

import { suggestMappings } from '@morphism/matcher';
import { parseSource, type ParseSourceOptions } from '@morphism/parsers';
import { profileDataset } from '@morphism/profiler';
import type { TargetField } from '@morphism/schema';

import {
  combineAIWithDeterministic,
  preparePrivacyPreview,
  resolveModelCapabilities,
  runMappingAI,
  type ProviderConfig,
} from './index.js';

type LiveFixture = {
  name: string;
  buffer: () => Promise<Buffer>;
  parse: ParseSourceOptions;
  targetFields: TargetField[];
  expected: { target: string; source: string };
};

const key = process.env.MORPHISM_LIVE_GEMINI_KEY;
const config: ProviderConfig = {
  id: 'live_gemini',
  provider: 'gemini',
  model: 'gemini-3.5-flash',
  privacyAcknowledged: true,
  retentionWarning: 'Synthetic fixture only. No production data is sent.',
};

const field = (path: string, type: TargetField['type'], description: string): TargetField => ({
  path,
  type,
  required: true,
  nullable: false,
  description,
});

const fixtures: LiveFixture[] = [
  {
    name: 'CSV catalogue net amount',
    buffer: async () => Buffer.from('SKU,AMT,NET_AMT\nSKU-001,118.00,100.00\nSKU-002,236.00,200.00\n'),
    parse: { fileName: 'catalogue.csv', mimeType: 'text/csv' },
    targetFields: [
      field('catalogue.sku', 'string', 'Catalog stock keeping unit.'),
      field('pricing.netAmount', 'decimal', 'Net amount before tax; do not use gross amount.'),
    ],
    expected: { target: 'pricing.netAmount', source: 'NET_AMT' },
  },
  {
    name: 'TSV customer billing contact',
    buffer: async () =>
      Buffer.from(
        'CUSTOMER_ID\tBILLING_EMAIL\tSHIPPING_EMAIL\nC-001\tbilling@example.test\tdelivery@example.test\n',
      ),
    parse: { fileName: 'customers.tsv', mimeType: 'text/tab-separated-values' },
    targetFields: [
      field('customer.id', 'string', 'Customer identifier.'),
      field('customer.billingEmail', 'string', 'Email address for invoices and billing correspondence.'),
    ],
    expected: { target: 'customer.billingEmail', source: 'BILLING_EMAIL' },
  },
  {
    name: 'XLSX invoice ledger totals',
    buffer: async () => xlsxBuffer(['INVOICE_ID', 'SUBTOTAL', 'TAX', 'TOTAL'], [
      ['INV-001', 100, 18, 118],
      ['INV-002', 200, 36, 236],
    ]),
    parse: {
      fileName: 'invoice-ledger.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
    targetFields: [
      field('invoice.subtotal', 'decimal', 'Invoice subtotal before tax.'),
      field('invoice.taxAmount', 'decimal', 'Tax charged on the invoice.'),
      field('invoice.total', 'decimal', 'Invoice total after tax.'),
    ],
    expected: { target: 'invoice.total', source: 'TOTAL' },
  },
  {
    name: 'JSON shipment delivery date',
    buffer: async () =>
      Buffer.from(
        JSON.stringify([
          { shipment_id: 'S-001', pickup_date: '2026-07-01', delivery_date: '2026-07-04' },
        ]),
      ),
    parse: { fileName: 'shipments.json', mimeType: 'application/json' },
    targetFields: [
      field('shipment.pickupDate', 'date', 'Date the carrier collected the shipment.'),
      field('shipment.deliveryDate', 'date', 'Date the shipment was delivered to its destination.'),
    ],
    expected: { target: 'shipment.deliveryDate', source: 'delivery_date' },
  },
  {
    name: 'NDJSON settlement net amount',
    buffer: async () =>
      Buffer.from(
        [
          JSON.stringify({ settlement_id: 'ST-001', gross_amount: 118, fee_amount: 18, net_amount: 100 }),
          JSON.stringify({ settlement_id: 'ST-002', gross_amount: 236, fee_amount: 36, net_amount: 200 }),
        ].join('\n'),
      ),
    parse: { fileName: 'settlements.ndjson', mimeType: 'application/x-ndjson' },
    targetFields: [
      field('settlement.grossAmount', 'decimal', 'Gross settlement amount before fees.'),
      field('settlement.feeAmount', 'decimal', 'Fee withheld from the settlement.'),
      field('settlement.netAmount', 'decimal', 'Net settlement amount after fees.'),
    ],
    expected: { target: 'settlement.netAmount', source: 'net_amount' },
  },
];

describe.skipIf(!key)('live Gemini semantic mapping matrix', () => {
  it(
    'runs CSV, TSV, XLSX, JSON, and NDJSON through parsing, profiling, deterministic evidence, and AI materialization',
    async () => {
      const capabilities = await resolveModelCapabilities(config, key!);
      let completed = 0;
      for (const fixture of fixtures) {
        try {
          const dataset = await parseSource(await fixture.buffer(), fixture.parse);
          const profile = profileDataset(dataset);
          const preview = preparePrivacyPreview({
            config,
            sourceFields: profile.fields,
            targetFields: fixture.targetFields,
          });
          const deterministic = suggestMappings(profile.fields, fixture.targetFields);
          const result = await runMappingAI({
            config,
            secret: key!,
            preview,
            sourceNames: new Set(profile.fields.map((item) => item.name)),
            targetNames: new Set(fixture.targetFields.map((item) => item.path)),
            runtime: {
              ...(capabilities.outputTokenLimit
                ? { maxOutputTokens: capabilities.outputTokenLimit }
                : {}),
            },
          });
          const proposals = combineAIWithDeterministic(result.response, deterministic);
          const expectedProposal = proposals.find(
            (proposal) =>
              proposal.target === fixture.expected.target &&
              proposal.sources.includes(fixture.expected.source),
          );
          if (!expectedProposal)
            throw new Error(
              `Live matrix semantic selection failed for ${fixture.name}: expected ${fixture.expected.target} from ${fixture.expected.source}; received approved-schema sources ${JSON.stringify(proposals.map((proposal) => ({ target: proposal.target, sources: proposal.sources })))}`,
            );
          expect(expectedProposal.target).toBe(fixture.expected.target);
          completed += 1;
        } catch (error) {
          if (statusCode(error) === 429)
            throw new Error(
              `Live Gemini rate limit after ${completed}/${fixtures.length} isolated fixtures; no further fixture was sent.`,
            );
          throw error;
        }
      }
    },
    10 * 60_000,
  );
});

async function xlsxBuffer(headers: string[], rows: Array<Array<string | number>>): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Ledger');
  sheet.addRow(headers);
  rows.forEach((row) => sheet.addRow(row));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function statusCode(error: unknown): number | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 3 && typeof current === 'object' && current !== null; depth += 1) {
    const value = (current as { statusCode?: unknown }).statusCode;
    if (typeof value === 'number') return value;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}
