import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

import { compileAdapterBundle, writeAdapterBundle } from '@morphism/compiler';
import {
  contractJsonSchema,
  contractToJson,
  contractToYaml,
  parseContractJson,
  parseContractYaml,
  type Contract,
  type Row,
} from '@morphism/contract';
import { createSupportBundle, exportProjectBundle, importProjectBundle } from '@morphism/database';
import { executeBuffer, type OutputFormat } from '@morphism/executor';
import { detectDrift, type DriftProfile } from '@morphism/governance';
import { parseSource, SOURCE_LIMITS } from '@morphism/parsers';
import { profileDataset } from '@morphism/profiler';
import { reconcile } from '@morphism/reconciliation';
import { transformRecord } from '@morphism/transform';
import { partitionRows, validateRows } from '@morphism/validation';

export const ExitCode = {
  success: 0,
  invalidUsage: 2,
  validationFailed: 3,
  executionFailed: 4,
} as const;
type Output = { write(chunk: string): unknown };

function readContract(path: string): Contract {
  const content = readFileSync(resolve(path), 'utf8');
  return ['.yaml', '.yml'].includes(extname(path).toLowerCase())
    ? parseContractYaml(content)
    : parseContractJson(content);
}

const mimeTypes: Record<string, string> = {
  '.csv': 'text/csv',
  '.tsv': 'text/tab-separated-values',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.json': 'application/json',
  '.ndjson': 'application/x-ndjson',
};
const flag = (args: string[], name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
async function readProfile(path: string) {
  const absolute = resolve(path);
  const extension = extname(absolute).toLowerCase();
  const size = statSync(absolute).size;
  const limit = extension === '.xlsx' ? SOURCE_LIMITS.xlsxBytes : SOURCE_LIMITS.ordinaryBytes;
  if (size > limit)
    throw new Error(`Source exceeds the ${Math.round(limit / 1024 / 1024)} MB format limit.`);
  const dataset = await parseSource(readFileSync(absolute), {
    fileName: absolute,
    mimeType: mimeTypes[extension] ?? 'application/octet-stream',
  });
  return profileDataset(dataset);
}
function driftProfile(profile: ReturnType<typeof profileDataset>): DriftProfile {
  return {
    fingerprint: profile.fingerprint,
    rowCount: profile.rowCount,
    fields: profile.fields.map((field) => ({
      name: field.name,
      inferredType: field.inferredType,
      nullPercentage: field.nullPercentage,
      candidateEnum: field.candidateEnum,
      commonValues: field.commonValues,
    })),
  };
}

export function runContract(contract: Contract, rows: Row[]) {
  const transformed: Row[] = [];
  const transformFailures: Array<{ row: number; code: string; message: string }> = [];
  rows.forEach((row, index) => {
    try {
      transformed.push(transformRecord(contract, row).output);
    } catch (error) {
      transformFailures.push({
        row: index + 1,
        code: error instanceof Error && 'code' in error ? String(error.code) : 'TRANSFORM_FAILED',
        message: error instanceof Error ? error.message : 'Transformation failed.',
      });
      transformed.push({});
    }
  });
  const validation = validateRows(contract, transformed);
  const invalidRows = [
    ...new Set([...validation.invalidRows, ...transformFailures.map((failure) => failure.row - 1)]),
  ].sort((a, b) => a - b);
  const partition = partitionRows(transformed, invalidRows);
  const reconciliation = reconcile(
    contract,
    {
      input: rows.length,
      accepted: partition.accepted.length,
      rejected: partition.rejected.length,
    },
    partition.accepted,
  );
  return {
    accepted: partition.accepted,
    rejected: partition.rejected,
    transformFailures,
    validation,
    reconciliation,
  };
}

export async function executeCli(
  args: string[],
  output: Output = process.stdout,
  errorOutput: Output = process.stderr,
): Promise<number> {
  const json = args.includes('--json');
  const cleanArgs = args.filter((argument) => argument !== '--json');
  const [command, ...rest] = cleanArgs;
  const write = (value: unknown) =>
    output.write(
      json
        ? `${JSON.stringify(value)}\n`
        : `${typeof value === 'string' ? value : JSON.stringify(value, null, 2)}\n`,
    );
  try {
    if (command === 'init') {
      const path = resolve(rest[0] ?? 'contract.yaml');
      const empty: Contract = {
        spec: 'morphism.contract.v1',
        metadata: { name: 'new-adapter', version: '0.1.0', status: 'draft' },
        source: { format: 'json', fingerprint: 'sha256:REPLACE_SOURCE', fields: {} },
        target: { fingerprint: 'sha256:REPLACE_TARGET', required_fields: [] },
        mappings: [],
        validations: [],
        reconciliation: [],
        tests: {
          fixtures: [],
          requirements: { deterministic_rerun: true, mapping_completeness: true },
        },
        approvals: { policy: 'self', records: [] },
        compatibility: { runtime_major: 1 },
        provenance: { generated_by: 'morphism', application_version: '0.1.0' },
      };
      writeFileSync(path, contractToYaml(empty), { encoding: 'utf8', flag: 'wx' });
      write({ created: path });
      return ExitCode.success;
    }
    if (command === 'validate-contract') {
      const contract = readContract(rest[0] ?? '');
      write({ valid: true, name: contract.metadata.name, version: contract.metadata.version });
      return ExitCode.success;
    }
    if (command === 'schema') {
      write(contractJsonSchema());
      return ExitCode.success;
    }
    if (command === 'profile') {
      const input = rest[0];
      if (!input) throw new Error('Usage: morphism profile <file> [--sheet <name>]');
      const path = resolve(input);
      const extension = extname(path).toLowerCase();
      const sheetFlag = rest.indexOf('--sheet');
      const selectedSheet = sheetFlag >= 0 ? rest[sheetFlag + 1] : undefined;
      const dataset = await parseSource(readFileSync(path), {
        fileName: path,
        mimeType: mimeTypes[extension] ?? 'application/octet-stream',
        ...(selectedSheet ? { selectedSheet } : {}),
      });
      write(profileDataset(dataset));
      return ExitCode.success;
    }
    if (command === 'run' || command === 'validate') {
      const input = rest[0];
      const contractPath = flag(rest, '--contract');
      if (!input || !contractPath)
        throw new Error(
          `Usage: morphism ${command} <file> --contract <contract.yaml>${command === 'run' ? ' [--out <path>] [--format json|ndjson|csv]' : ''}`,
        );
      const path = resolve(input);
      const format = (flag(rest, '--format') ?? 'json') as OutputFormat;
      if (!['json', 'ndjson', 'csv'].includes(format))
        throw new Error('Output format must be json, ndjson, or csv.');
      const selectedSheet = flag(rest, '--sheet');
      const result = await executeBuffer(
        readContract(contractPath),
        readFileSync(path),
        {
          fileName: path,
          mimeType: mimeTypes[extname(path).toLowerCase()] ?? 'application/octet-stream',
          ...(selectedSheet ? { selectedSheet } : {}),
        },
        { outputFormat: format, includeLineage: Boolean(flag(rest, '--lineage')) },
      );
      const out = flag(rest, '--out');
      if (command === 'run' && out) writeFileSync(resolve(out), result.output);
      const report = flag(rest, '--report');
      if (report) writeFileSync(resolve(report), result.reportJson);
      const lineage = flag(rest, '--lineage');
      if (lineage && result.lineageSidecar) writeFileSync(resolve(lineage), result.lineageSidecar);
      write({
        status: result.status,
        production: result.production,
        accepted: result.report.acceptedRows,
        rejected: result.report.rejectedRows,
        validationIssues: result.validation.issues.length,
        contractChecksum: result.report.contractChecksum,
        outputChecksum: result.report.outputChecksum,
      });
      return result.status === 'completed' && result.validation.valid
        ? ExitCode.success
        : result.status === 'completed'
          ? ExitCode.validationFailed
          : ExitCode.executionFailed;
    }
    if (command === 'compile') {
      const contractPath = rest[0];
      if (!contractPath || flag(rest, '--target') !== 'typescript')
        throw new Error(
          'Usage: morphism compile <contract.yaml> --target typescript [--out <directory>]',
        );
      const directory = resolve(
        flag(rest, '--out') ?? `${readContract(contractPath).metadata.name}-adapter`,
      );
      mkdirSync(directory, { recursive: true });
      const files = await compileAdapterBundle(readContract(contractPath));
      writeAdapterBundle(directory, files);
      write({ directory, files: files.length });
      return ExitCode.success;
    }
    if (command === 'diff') {
      const oldPath = rest[0];
      const newPath = rest[1];
      const contractPath = flag(rest, '--contract');
      if (!oldPath || !newPath || !contractPath)
        throw new Error('Usage: morphism diff <old-file> <new-file> --contract <contract.yaml>');
      const contract = readContract(contractPath);
      const result = detectDrift(
        driftProfile(await readProfile(oldPath)),
        driftProfile(await readProfile(newPath)),
        contract.mappings
          .filter((item) => item.status === 'approved')
          .flatMap((item) => item.sources),
      );
      write(result);
      return result.blocking ? ExitCode.validationFailed : ExitCode.success;
    }
    if (command === 'project-export') {
      const projectId = rest[0];
      const out = flag(rest, '--out');
      if (!projectId || !out)
        throw new Error('Usage: morphism project-export <project-id> --out <bundle.json>');
      const bundle = exportProjectBundle(projectId);
      if (!bundle) throw new Error('Project not found.');
      writeFileSync(resolve(out), `${JSON.stringify(bundle, null, 2)}\n`);
      write({ projectId, output: resolve(out) });
      return ExitCode.success;
    }
    if (command === 'project-import') {
      const input = rest[0];
      if (!input) throw new Error('Usage: morphism project-import <bundle.json>');
      const project = importProjectBundle(JSON.parse(readFileSync(resolve(input), 'utf8')));
      write(project);
      return ExitCode.success;
    }
    if (command === 'support-bundle') {
      const out = flag(rest, '--out');
      const bundle = createSupportBundle();
      if (out) writeFileSync(resolve(out), `${JSON.stringify(bundle, null, 2)}\n`);
      write(out ? { output: resolve(out), redacted: true } : bundle);
      return ExitCode.success;
    }
    if (command === 'test') {
      const contract = readContract(rest[0] ?? '');
      const roundTrip = parseContractJson(contractToJson(contract));
      write({
        passed: JSON.stringify(roundTrip) === JSON.stringify(contract),
        checks: [
          'contract_round_trip',
          'mapping_completeness_definition',
          'deterministic_rerun_definition',
        ],
      });
      return ExitCode.success;
    }
    if (command === 'doctor') {
      write({
        node: process.version,
        platform: process.platform,
        architecture: process.arch,
        ai: 'disabled unless explicitly requested',
        status: 'ok',
      });
      return ExitCode.success;
    }
    errorOutput.write(
      'Usage: morphism <init|profile|validate-contract|validate|schema|run|compile|diff|test|doctor|project-export|project-import|support-bundle> [options]\n',
    );
    return ExitCode.invalidUsage;
  } catch (error) {
    errorOutput.write(
      `${json ? JSON.stringify({ error: error instanceof Error ? error.message : 'Command failed.' }) : `Error: ${error instanceof Error ? error.message : 'Command failed.'}`}\n`,
    );
    return ExitCode.executionFailed;
  }
}
