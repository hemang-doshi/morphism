import ExcelJS from 'exceljs';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import yauzl from 'yauzl';

import type { JsonValue, Row } from '@morphism/contract';
import { isSpreadsheetFormulaCell, safeFileName } from '@morphism/security';

export const SOURCE_LIMITS = { ordinaryBytes: 100 * 1024 * 1024, xlsxBytes: 50 * 1024 * 1024, rows: 250_000, fields: 500, cellBytes: 1024 * 1024, jsonDepth: 50 } as const;
export type SourceFormat = 'csv' | 'tsv' | 'xlsx' | 'json' | 'ndjson';
export type ParseIssue = { code: string; row?: number; field?: string; message: string };
export type SheetInfo = { name: string; state: 'visible' | 'hidden' | 'veryHidden'; rows: number; fields: number };
export type ParsedDataset = { format: SourceFormat; encoding?: string; delimiter?: string; headers: string[]; rows: Row[]; issues: ParseIssue[]; sheets?: SheetInfo[]; selectedSheet?: string; safeName: string; formulaCells: number; formulaInjectionCells: number };
export type ParseSourceOptions = { fileName: string; mimeType: string; selectedSheet?: string };
export type StreamDelimitedOptions = { format: 'csv' | 'tsv'; delimiter?: string };

export class SourceParseError extends Error {
  constructor(public readonly code: string, message: string, public readonly details: Record<string, unknown> = {}) { super(message); this.name = 'SourceParseError'; }
}

const mimeTypes: Record<SourceFormat, Set<string>> = {
  csv: new Set(['text/csv', 'text/plain', 'application/csv', 'application/vnd.ms-excel']),
  tsv: new Set(['text/tab-separated-values', 'text/plain']),
  xlsx: new Set(['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream']),
  json: new Set(['application/json', 'text/json', 'text/plain']),
  ndjson: new Set(['application/x-ndjson', 'application/ndjson', 'text/plain', 'application/json']),
};

function sourceFormat(options: ParseSourceOptions, buffer: Buffer): SourceFormat {
  const extension = extname(options.fileName).toLowerCase();
  if (extension === '.zip') throw new SourceParseError('ARCHIVE_REJECTED', 'ZIP archives are not supported. Upload the source dataset directly.');
  if (extension === '.xlsm') throw new SourceParseError('XLSM_REJECTED', 'Macro-enabled workbooks are not supported. Save a macro-free XLSX copy.');
  const formats: Record<string, SourceFormat> = { '.csv': 'csv', '.tsv': 'tsv', '.xlsx': 'xlsx', '.json': 'json', '.ndjson': 'ndjson' };
  const format = formats[extension];
  if (!format) throw new SourceParseError('FORMAT_UNSUPPORTED', 'Supported formats are CSV, TSV, XLSX, JSON, and NDJSON.');
  const mime = options.mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!mimeTypes[format].has(mime)) throw new SourceParseError('MIME_MISMATCH', `The ${mime || 'missing'} MIME type does not match a ${format.toUpperCase()} source.`);
  const zipMagic = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  if (format === 'xlsx' && !zipMagic) throw new SourceParseError('XLSX_MAGIC_INVALID', 'The file extension is XLSX but the file signature is not an XLSX container.');
  if (format !== 'xlsx' && zipMagic) throw new SourceParseError('ARCHIVE_REJECTED', 'Archive content is not accepted for text source formats.');
  return format;
}

function decodeText(buffer: Buffer): { text: string; encoding: string } {
  try {
    if (buffer[0] === 0xff && buffer[1] === 0xfe) return { text: new TextDecoder('utf-16le', { fatal: true }).decode(buffer.subarray(2)), encoding: 'UTF-16LE' };
    if (buffer[0] === 0xfe && buffer[1] === 0xff) {
      const swapped = Buffer.allocUnsafe(buffer.length - 2); for (let index = 2; index + 1 < buffer.length; index += 2) { swapped[index - 2] = buffer[index + 1]!; swapped[index - 1] = buffer[index]!; }
      return { text: new TextDecoder('utf-16le', { fatal: true }).decode(swapped), encoding: 'UTF-16BE' };
    }
    const start = buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf ? 3 : 0;
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(start)), encoding: 'UTF-8' };
  } catch { throw new SourceParseError('ENCODING_INVALID', 'The file is not valid UTF-8, UTF-16LE, or UTF-16BE text.'); }
}

function detectDelimiter(text: string, preferred?: string): string {
  if (preferred) return preferred;
  const candidates = [',', '\t', ';', '|']; const counts = new Map(candidates.map((candidate) => [candidate, [] as number[]]));
  let quoted = false; let lineCount = 0; const current = Object.fromEntries(candidates.map((candidate) => [candidate, 0])) as Record<string, number>;
  for (let index = 0; index < Math.min(text.length, 128_000) && lineCount < 50; index += 1) {
    const char = text[index]!; if (char === '"') { if (quoted && text[index + 1] === '"') index += 1; else quoted = !quoted; }
    else if (!quoted && candidates.includes(char)) current[char] = (current[char] ?? 0) + 1;
    else if (!quoted && (char === '\n' || char === '\r')) { if (char === '\r' && text[index + 1] === '\n') index += 1; for (const candidate of candidates) counts.get(candidate)!.push(current[candidate] ?? 0); for (const candidate of candidates) current[candidate] = 0; lineCount += 1; }
  }
  return candidates.sort((left, right) => {
    const score = (candidate: string) => { const values = counts.get(candidate)!.filter((value) => value > 0); return values.length ? values.length * 100 + Math.min(...values) * 10 - (Math.max(...values) - Math.min(...values)) : 0; };
    return score(right) - score(left);
  })[0] ?? ',';
}

function delimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let quoted = false;
  const pushCell = () => { if (Buffer.byteLength(cell, 'utf8') > SOURCE_LIMITS.cellBytes) throw new SourceParseError('CELL_TOO_LARGE', 'A cell exceeds the 1 MB limit.'); row.push(cell); cell = ''; };
  const pushRow = () => { pushCell(); rows.push(row); row = []; if (rows.length > SOURCE_LIMITS.rows + 1) throw new SourceParseError('ROW_LIMIT_EXCEEDED', `Sources may contain at most ${SOURCE_LIMITS.rows.toLocaleString('en')} rows.`); };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!;
    if (quoted) { if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; } else if (char === '"') quoted = false; else cell += char; }
    else if (char === '"' && cell.length === 0) quoted = true;
    else if (char === delimiter) pushCell();
    else if (char === '\n' || char === '\r') { if (char === '\r' && text[index + 1] === '\n') index += 1; pushRow(); }
    else cell += char;
  }
  if (quoted) throw new SourceParseError('CSV_MALFORMED', 'A quoted field is not terminated.');
  if (cell.length > 0 || row.length > 0) pushRow();
  while (rows.length && rows.at(-1)?.every((value) => value === '')) rows.pop();
  return rows;
}

function rowsToDataset(matrix: string[][]): { headers: string[]; rows: Row[]; issues: ParseIssue[]; formulaInjectionCells: number } {
  const headerIndex = matrix.findIndex((row) => row.some((cell) => cell.trim() !== ''));
  if (headerIndex < 0) throw new SourceParseError('SOURCE_EMPTY', 'The source does not contain a header row.');
  const headers = matrix[headerIndex]!.map((header) => header.trim());
  if (headers.length > SOURCE_LIMITS.fields) throw new SourceParseError('FIELD_LIMIT_EXCEEDED', `Sources may contain at most ${SOURCE_LIMITS.fields} fields.`);
  const blank = headers.flatMap((header, index) => header ? [] : [index + 1]);
  if (blank.length) throw new SourceParseError('BLANK_HEADERS', 'Header names cannot be blank.', { columns: blank });
  const seen = new Set<string>(); const duplicates = new Set<string>(); for (const header of headers) { const normalized = header.toLocaleLowerCase('en'); if (seen.has(normalized)) duplicates.add(header); seen.add(normalized); }
  if (duplicates.size) throw new SourceParseError('DUPLICATE_HEADERS', 'Header names must be unique.', { headers: [...duplicates] });
  const issues: ParseIssue[] = headerIndex ? [{ code: 'HEADER_PREAMBLE', message: `${headerIndex} preamble row(s) were skipped.` }] : [];
  const rows: Row[] = []; let formulaInjectionCells = 0;
  matrix.slice(headerIndex + 1).forEach((values, offset) => {
    if (values.every((value) => value === '')) return;
    if (values.length !== headers.length) { issues.push({ code: 'MALFORMED_ROW', row: headerIndex + offset + 2, message: `Expected ${headers.length} cells but found ${values.length}.` }); return; }
    const row: Row = {}; headers.forEach((header, index) => { const value = values[index] ?? ''; if (isSpreadsheetFormulaCell(value)) formulaInjectionCells += 1; row[header] = value === '' ? null : value; }); rows.push(row);
  });
  return { headers, rows, issues, formulaInjectionCells };
}

function assertJsonDepth(text: string): void {
  let depth = 0; let quoted = false; let escaped = false;
  for (const char of text) {
    if (quoted) { if (escaped) escaped = false; else if (char === '\\') escaped = true; else if (char === '"') quoted = false; continue; }
    if (char === '"') quoted = true;
    else if (char === '{' || char === '[') { depth += 1; if (depth > SOURCE_LIMITS.jsonDepth) throw new SourceParseError('JSON_DEPTH_EXCEEDED', `JSON nesting may not exceed ${SOURCE_LIMITS.jsonDepth}.`); }
    else if (char === '}' || char === ']') depth -= 1;
  }
}

function jsonRows(value: unknown): Row[] {
  const values = Array.isArray(value) ? value : [value];
  if (values.length > SOURCE_LIMITS.rows) throw new SourceParseError('ROW_LIMIT_EXCEEDED', `Sources may contain at most ${SOURCE_LIMITS.rows.toLocaleString('en')} rows.`);
  return values.map((item, index) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new SourceParseError('JSON_ROW_INVALID', `JSON row ${index + 1} is not an object.`);
    const record = item as Row; if (Object.keys(record).length > SOURCE_LIMITS.fields) throw new SourceParseError('FIELD_LIMIT_EXCEEDED', `JSON row ${index + 1} exceeds ${SOURCE_LIMITS.fields} fields.`);
    for (const [field, cell] of Object.entries(record)) if (Buffer.byteLength(JSON.stringify(cell), 'utf8') > SOURCE_LIMITS.cellBytes) throw new SourceParseError('CELL_TOO_LARGE', `Field ${field} in JSON row ${index + 1} exceeds 1 MB.`);
    return record;
  });
}

function normalizeExcelValue(value: ExcelJS.CellValue): JsonValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if ('result' in value) return normalizeExcelValue(value.result as ExcelJS.CellValue);
  if ('text' in value && typeof value.text === 'string') return value.text;
  if ('richText' in value) return value.richText.map((part) => part.text).join('');
  if ('error' in value) return String(value.error);
  return String(value);
}

function xmlDecode(value: string): string {
  return value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)));
}

async function inspectXlsx(buffer: Buffer): Promise<Array<{ name: string; id: number; state: SheetInfo['state']; rId: string }>> {
  const zip = await yauzl.fromBufferPromise(buffer, { decodeStrings: true, validateEntrySizes: true, strictFileNames: true });
  let totalUncompressed = 0; let entryCount = 0; let workbookXml: string | undefined;
  for await (const entry of zip.eachEntry()) {
    entryCount += 1; totalUncompressed += entry.uncompressedSize;
    if (entryCount > 10_000 || entry.uncompressedSize > 250 * 1024 * 1024 || totalUncompressed > 1024 * 1024 * 1024) throw new SourceParseError('XLSX_EXPANSION_LIMIT', 'The workbook exceeds safe archive expansion limits.');
    const normalized = entry.fileName.replaceAll('\\', '/');
    if (normalized.endsWith('/vbaProject.bin')) throw new SourceParseError('XLSX_MACRO_REJECTED', 'The workbook contains a macro project and cannot be processed.');
    if (normalized === 'xl/workbook.xml') {
      if (entry.uncompressedSize > 1024 * 1024) throw new SourceParseError('XLSX_METADATA_LIMIT', 'Workbook metadata exceeds the 1 MB limit.');
      const chunks: Buffer[] = []; const stream = await zip.openReadStreamPromise(entry); for await (const chunk of stream) chunks.push(Buffer.from(chunk)); workbookXml = Buffer.concat(chunks).toString('utf8');
    }
  }
  if (!workbookXml) throw new SourceParseError('XLSX_MALFORMED', 'The XLSX workbook metadata is missing.');
  return [...workbookXml.matchAll(/<sheet\b([^>]*)\/?\s*>/g)].map((match, index) => {
    const attributes = match[1] ?? ''; const attribute = (name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attributes)?.[1];
    const name = attribute('name'); const rId = attribute('r:id'); if (!name || !rId) throw new SourceParseError('XLSX_MALFORMED', 'A worksheet metadata record is incomplete.');
    const state = attribute('state'); return { name: xmlDecode(name), id: Number(attribute('sheetId') ?? index + 1), state: state === 'hidden' || state === 'veryHidden' ? state : 'visible', rId };
  });
}

async function parseXlsx(buffer: Buffer, options: ParseSourceOptions): Promise<Omit<ParsedDataset, 'format' | 'safeName'>> {
  let sheetModels: Awaited<ReturnType<typeof inspectXlsx>>;
  try { sheetModels = await inspectXlsx(buffer); } catch (error) { if (error instanceof SourceParseError) throw error; throw new SourceParseError('XLSX_MALFORMED', 'The XLSX container could not be inspected safely.'); }
  const sheets: SheetInfo[] = sheetModels.map((sheet) => ({ name: sheet.name, state: sheet.state, rows: 0, fields: 0 }));
  if (!options.selectedSheet && sheets.length > 1) throw new SourceParseError('XLSX_SHEET_REQUIRED', 'Choose one worksheet before profiling.', { sheets });
  const selectedName = options.selectedSheet ?? sheets[0]?.name;
  if (!selectedName || !sheets.some((sheet) => sheet.name === selectedName)) throw new SourceParseError('XLSX_SHEET_REQUIRED', 'The selected worksheet was not found.', { sheets });
  const workbook = new ExcelJS.stream.xlsx.WorkbookReader(Readable.from([buffer]), { entries: 'emit', sharedStrings: 'cache', hyperlinks: 'ignore', styles: 'ignore', worksheets: 'emit' });
  (workbook as unknown as { model: { sheets: typeof sheetModels } }).model = { sheets: sheetModels };
  const matrix: string[][] = []; let formulaCells = 0;
  try {
    for await (const rawSheet of workbook) {
      const sheet = rawSheet as typeof rawSheet & { id: number; name: string; state: SheetInfo['state'] };
      const sheetName = sheetModels.find((candidate) => candidate.id === Number(sheet.id))?.name ?? sheet.name;
      const info = sheets.find((candidate) => candidate.name === sheetName); if (!info || sheetName !== selectedName) continue;
      for await (const row of sheet) {
        if (matrix.length > SOURCE_LIMITS.rows) throw new SourceParseError('ROW_LIMIT_EXCEEDED', `The worksheet exceeds ${SOURCE_LIMITS.rows.toLocaleString('en')} data rows.`);
        const width = Math.max(row.cellCount, row.actualCellCount); if (width > SOURCE_LIMITS.fields) throw new SourceParseError('FIELD_LIMIT_EXCEEDED', `The worksheet exceeds ${SOURCE_LIMITS.fields} fields.`);
        info.rows += 1; info.fields = Math.max(info.fields, width);
        const values: string[] = []; for (let column = 1; column <= width; column += 1) { const cell = row.getCell(column); if (cell.formula) formulaCells += 1; const value = normalizeExcelValue(cell.value); const text = value === null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value); if (Buffer.byteLength(text, 'utf8') > SOURCE_LIMITS.cellBytes) throw new SourceParseError('CELL_TOO_LARGE', 'A workbook cell exceeds the 1 MB limit.'); values.push(text); } matrix.push(values);
      }
    }
  } catch (error) { if (error instanceof SourceParseError) throw error; throw new SourceParseError('XLSX_MALFORMED', 'The XLSX workbook could not be parsed safely.'); }
  const parsed = rowsToDataset(matrix);
  return { ...parsed, sheets, selectedSheet: selectedName, formulaCells };
}

export async function parseSource(buffer: Buffer, options: ParseSourceOptions): Promise<ParsedDataset> {
  const format = sourceFormat(options, buffer); const limit = format === 'xlsx' ? SOURCE_LIMITS.xlsxBytes : SOURCE_LIMITS.ordinaryBytes;
  if (buffer.length > limit) throw new SourceParseError('FILE_TOO_LARGE', `${format.toUpperCase()} sources may not exceed ${Math.round(limit / 1024 / 1024)} MB.`, { actualBytes: buffer.length, limitBytes: limit });
  const safeName = safeFileName(options.fileName);
  if (format === 'xlsx') return { format, safeName, ...(await parseXlsx(buffer, options)) };
  const { text, encoding } = decodeText(buffer);
  if (format === 'csv' || format === 'tsv') { const delimiter = detectDelimiter(text, format === 'tsv' ? '\t' : undefined); const parsed = rowsToDataset(delimitedRows(text, delimiter)); return { format, safeName, encoding, delimiter, ...parsed, formulaCells: 0 }; }
  assertJsonDepth(text);
  let rows: Row[];
  if (format === 'ndjson') { rows = text.split(/\r?\n/).filter((line) => line.trim()).flatMap((line, index) => { try { return jsonRows(JSON.parse(line) as unknown); } catch (error) { if (error instanceof SourceParseError) throw error; throw new SourceParseError('NDJSON_MALFORMED', `NDJSON line ${index + 1} is malformed.`); } }); }
  else { try { rows = jsonRows(JSON.parse(text) as unknown); } catch (error) { if (error instanceof SourceParseError) throw error; throw new SourceParseError('JSON_MALFORMED', 'The JSON source is malformed.'); } }
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))]; if (headers.length > SOURCE_LIMITS.fields) throw new SourceParseError('FIELD_LIMIT_EXCEEDED', `The dataset exceeds ${SOURCE_LIMITS.fields} fields.`);
  return { format, safeName, encoding, headers, rows, issues: [], formulaCells: 0, formulaInjectionCells: rows.flatMap((row) => Object.values(row)).filter((value) => typeof value === 'string' && isSpreadsheetFormulaCell(value)).length };
}

function validateStreamHeaders(values: string[]): string[] {
  const headers = values.map((value) => value.trim());
  if (headers.length > SOURCE_LIMITS.fields) throw new SourceParseError('FIELD_LIMIT_EXCEEDED', `Sources may contain at most ${SOURCE_LIMITS.fields} fields.`);
  if (headers.some((header) => !header)) throw new SourceParseError('BLANK_HEADERS', 'Header names cannot be blank.');
  const normalized = headers.map((header) => header.toLocaleLowerCase('en'));
  if (new Set(normalized).size !== normalized.length) throw new SourceParseError('DUPLICATE_HEADERS', 'Header names must be unique.');
  return headers;
}

export async function* streamDelimitedRows(input: AsyncIterable<Uint8Array>, options: StreamDelimitedOptions): AsyncGenerator<Row> {
  let decoder: TextDecoder | undefined; let encoding: 'utf-8' | 'utf-16le' = 'utf-8'; let firstChunk = true; let delimiter = options.delimiter ?? (options.format === 'tsv' ? '\t' : undefined);
  let bytesRead = 0; let quoted = false; let quotePending = false; let cell = ''; let values: string[] = []; let headers: string[] | undefined; let skipLineFeed = false; let rowCount = 0;
  const completedRows: Row[] = [];
  const pushCell = () => { if (Buffer.byteLength(cell, 'utf8') > SOURCE_LIMITS.cellBytes) throw new SourceParseError('CELL_TOO_LARGE', 'A cell exceeds the 1 MB limit.'); values.push(cell); cell = ''; };
  const pushRow = () => {
    pushCell(); const current = values; values = []; if (current.every((value) => value === '')) return;
    if (!headers) { headers = validateStreamHeaders(current); return; }
    rowCount += 1; if (rowCount > SOURCE_LIMITS.rows) throw new SourceParseError('ROW_LIMIT_EXCEEDED', `Sources may contain at most ${SOURCE_LIMITS.rows.toLocaleString('en')} rows.`);
    if (current.length !== headers.length) throw new SourceParseError('MALFORMED_ROW', `Row ${rowCount + 1} has ${current.length} cells; expected ${headers.length}.`);
    completedRows.push(Object.fromEntries(headers.map((header, index) => [header, current[index] === '' ? null : current[index]])) as Row);
  };
  const consume = (text: string) => {
    if (!delimiter) delimiter = detectDelimiter(text);
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index]!;
      if (skipLineFeed) { skipLineFeed = false; if (char === '\n') continue; }
      if (quotePending) { quotePending = false; if (char === '"') { cell += '"'; continue; } quoted = false; }
      if (quoted) { if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; } else if (char === '"' && index === text.length - 1) quotePending = true; else if (char === '"') quoted = false; else cell += char; }
      else if (char === '"' && cell.length === 0) quoted = true;
      else if (char === delimiter) pushCell();
      else if (char === '\r') { pushRow(); skipLineFeed = true; }
      else if (char === '\n') pushRow();
      else cell += char;
    }
  };
  for await (const chunk of input) {
    bytesRead += chunk.byteLength; if (bytesRead > SOURCE_LIMITS.ordinaryBytes) throw new SourceParseError('FILE_TOO_LARGE', 'Text sources may not exceed 100 MB.');
    let bytes = chunk;
    if (firstChunk) {
      firstChunk = false;
      if (chunk[0] === 0xff && chunk[1] === 0xfe) { encoding = 'utf-16le'; bytes = chunk.subarray(2); }
      else if (chunk[0] === 0xef && chunk[1] === 0xbb && chunk[2] === 0xbf) bytes = chunk.subarray(3);
      else if (chunk[0] === 0xfe && chunk[1] === 0xff) throw new SourceParseError('ENCODING_STREAM_UNSUPPORTED', 'Stream UTF-16BE sources must be converted to UTF-8 or uploaded as a bounded file.');
      decoder = new TextDecoder(encoding, { fatal: true });
    }
    try { consume(decoder!.decode(bytes, { stream: true })); }
    catch (error) { if (error instanceof SourceParseError) throw error; throw new SourceParseError('ENCODING_INVALID', 'The stream contains invalid text encoding.'); }
    while (completedRows.length) yield completedRows.shift()!;
  }
  if (decoder) consume(decoder.decode());
  if (quotePending) { quotePending = false; quoted = false; }
  if (quoted) throw new SourceParseError('CSV_MALFORMED', 'A quoted field is not terminated.');
  if (cell.length || values.length) pushRow();
  if (!headers) throw new SourceParseError('SOURCE_EMPTY', 'The source does not contain a header row.');
  while (completedRows.length) yield completedRows.shift()!;
}
