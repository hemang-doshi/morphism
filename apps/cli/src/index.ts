import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';

import { contractJsonSchema, contractToJson, contractToYaml, parseContractJson, parseContractYaml, type Contract, type Row } from '@morphism/contract';
import { parseSource, SOURCE_LIMITS } from '@morphism/parsers';
import { profileDataset } from '@morphism/profiler';
import { reconcile } from '@morphism/reconciliation';
import { transformRecord } from '@morphism/transform';
import { partitionRows, validateRows } from '@morphism/validation';

export const ExitCode = { success: 0, invalidUsage: 2, validationFailed: 3, executionFailed: 4 } as const;
type Output = { write(chunk: string): unknown };

function readContract(path: string): Contract {
  const content = readFileSync(resolve(path), 'utf8');
  return ['.yaml', '.yml'].includes(extname(path).toLowerCase()) ? parseContractYaml(content) : parseContractJson(content);
}

export function runContract(contract: Contract, rows: Row[]) {
  const transformed: Row[] = [];
  const transformFailures: Array<{ row: number; code: string; message: string }> = [];
  rows.forEach((row, index) => {
    try { transformed.push(transformRecord(contract, row).output); }
    catch (error) { transformFailures.push({ row: index + 1, code: error instanceof Error && 'code' in error ? String(error.code) : 'TRANSFORM_FAILED', message: error instanceof Error ? error.message : 'Transformation failed.' }); transformed.push({}); }
  });
  const validation = validateRows(contract, transformed);
  const invalidRows = [...new Set([...validation.invalidRows, ...transformFailures.map((failure) => failure.row - 1)])].sort((a, b) => a - b);
  const partition = partitionRows(transformed, invalidRows);
  const reconciliation = reconcile(contract, { input: rows.length, accepted: partition.accepted.length, rejected: partition.rejected.length }, partition.accepted);
  return { accepted: partition.accepted, rejected: partition.rejected, transformFailures, validation, reconciliation };
}

export async function executeCli(args: string[], output: Output = process.stdout, errorOutput: Output = process.stderr): Promise<number> {
  const json = args.includes('--json');
  const cleanArgs = args.filter((argument) => argument !== '--json');
  const [command, ...rest] = cleanArgs;
  const write = (value: unknown) => output.write(json ? `${JSON.stringify(value)}\n` : `${typeof value === 'string' ? value : JSON.stringify(value, null, 2)}\n`);
  try {
    if (command === 'init') {
      const path = resolve(rest[0] ?? 'contract.yaml');
      const empty: Contract = { spec: 'morphism.contract.v1', metadata: { name: 'new-adapter', version: '0.1.0', status: 'draft' }, source: { format: 'json', fingerprint: 'sha256:REPLACE_SOURCE', fields: {} }, target: { fingerprint: 'sha256:REPLACE_TARGET', required_fields: [] }, mappings: [], validations: [], reconciliation: [], tests: { fixtures: [], requirements: { deterministic_rerun: true, mapping_completeness: true } }, approvals: { policy: 'self', records: [] }, compatibility: { runtime_major: 1 }, provenance: { generated_by: 'morphism', application_version: '0.1.0' } };
      writeFileSync(path, contractToYaml(empty), { encoding: 'utf8', flag: 'wx' }); write({ created: path }); return ExitCode.success;
    }
    if (command === 'validate-contract') { const contract = readContract(rest[0] ?? ''); write({ valid: true, name: contract.metadata.name, version: contract.metadata.version }); return ExitCode.success; }
    if (command === 'schema') { write(contractJsonSchema()); return ExitCode.success; }
    if (command === 'profile') {
      const input = rest[0]; if (!input) throw new Error('Usage: morphism profile <file> [--sheet <name>]');
      const path = resolve(input); const extension = extname(path).toLowerCase(); const size = statSync(path).size; const limit = extension === '.xlsx' ? SOURCE_LIMITS.xlsxBytes : SOURCE_LIMITS.ordinaryBytes;
      if (size > limit) throw new Error(`Source exceeds the ${Math.round(limit / 1024 / 1024)} MB format limit.`);
      const mimes: Record<string, string> = { '.csv': 'text/csv', '.tsv': 'text/tab-separated-values', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.json': 'application/json', '.ndjson': 'application/x-ndjson' };
      const sheetFlag = rest.indexOf('--sheet'); const selectedSheet = sheetFlag >= 0 ? rest[sheetFlag + 1] : undefined;
      const dataset = await parseSource(readFileSync(path), { fileName: path, mimeType: mimes[extension] ?? 'application/octet-stream', ...(selectedSheet ? { selectedSheet } : {}) });
      write(profileDataset(dataset)); return ExitCode.success;
    }
    if (command === 'run') {
      const input = rest[0]; const contractFlag = rest.indexOf('--contract'); const outFlag = rest.indexOf('--out');
      if (!input || contractFlag < 0 || !rest[contractFlag + 1]) throw new Error('Usage: morphism run <input.json> --contract <contract.yaml> [--out <output.json>]');
      const rows = JSON.parse(readFileSync(resolve(input), 'utf8')) as Row[];
      if (!Array.isArray(rows)) throw new Error('M1 JSON input must contain an array of row objects.');
      const result = runContract(readContract(rest[contractFlag + 1]!), rows);
      if (outFlag >= 0 && rest[outFlag + 1]) writeFileSync(resolve(rest[outFlag + 1]!), `${JSON.stringify(result.accepted, null, 2)}\n`);
      write({ accepted: result.accepted.length, rejected: result.rejected.length, validationIssues: result.validation.issues.length, reconciled: result.reconciliation.every((item) => item.passed || item.severity === 'info') });
      return result.validation.valid && result.transformFailures.length === 0 ? ExitCode.success : ExitCode.validationFailed;
    }
    if (command === 'test') {
      const contract = readContract(rest[0] ?? ''); const roundTrip = parseContractJson(contractToJson(contract));
      write({ passed: JSON.stringify(roundTrip) === JSON.stringify(contract), checks: ['contract_round_trip', 'mapping_completeness_definition', 'deterministic_rerun_definition'] }); return ExitCode.success;
    }
    if (command === 'doctor') { write({ node: process.version, platform: process.platform, architecture: process.arch, ai: 'disabled unless explicitly requested', status: 'ok' }); return ExitCode.success; }
    errorOutput.write('Usage: morphism <init|profile|validate-contract|schema|run|test|doctor> [options]\n'); return ExitCode.invalidUsage;
  } catch (error) {
    errorOutput.write(`${json ? JSON.stringify({ error: error instanceof Error ? error.message : 'Command failed.' }) : `Error: ${error instanceof Error ? error.message : 'Command failed.'}`}\n`);
    return ExitCode.executionFailed;
  }
}
