import ExcelJS from 'exceljs';
import fc from 'fast-check';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';

import { parseSource, SourceParseError, streamDelimitedRows } from './index.js';

const csvOptions = { fileName: 'source.csv', mimeType: 'text/csv' };

describe('bounded source parsers', () => {
  it('detects delimiter, quoted newlines, malformed rows, and formula injection', async () => {
    const source = 'sku;title;value\r\nA;"line one\nline two";=2+2\r\nB;ordinary;3\r\nC;missing\r\n';
    const result = await parseSource(Buffer.from(source), csvOptions);
    expect(result).toMatchObject({ format: 'csv', delimiter: ';', headers: ['sku', 'title', 'value'], formulaInjectionCells: 1 });
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]?.title).toBe('line one\nline two');
    expect(result.issues).toEqual([expect.objectContaining({ code: 'MALFORMED_ROW', row: 4 })]);
  });

  it('rejects duplicate and blank headers, malformed quotes, archives, XLSM, and MIME mismatches', async () => {
    await expect(parseSource(Buffer.from('a,A\n1,2'), csvOptions)).rejects.toMatchObject({ code: 'DUPLICATE_HEADERS' });
    await expect(parseSource(Buffer.from('a,\n1,2'), csvOptions)).rejects.toMatchObject({ code: 'BLANK_HEADERS' });
    await expect(parseSource(Buffer.from('a,b\n"x,y'), csvOptions)).rejects.toMatchObject({ code: 'CSV_MALFORMED' });
    await expect(parseSource(Buffer.from('PK\u0003\u0004'), { fileName: 'source.zip', mimeType: 'application/zip' })).rejects.toMatchObject({ code: 'ARCHIVE_REJECTED' });
    await expect(parseSource(Buffer.alloc(0), { fileName: 'source.xlsm', mimeType: 'application/vnd.ms-excel' })).rejects.toMatchObject({ code: 'XLSM_REJECTED' });
    await expect(parseSource(Buffer.from('a,b'), { fileName: 'source.csv', mimeType: 'application/json' })).rejects.toMatchObject({ code: 'MIME_MISMATCH' });
  });

  it('caps JSON nesting and rejects non-object rows', async () => {
    const deep = `${'['.repeat(51)}0${']'.repeat(51)}`;
    await expect(parseSource(Buffer.from(deep), { fileName: 'source.json', mimeType: 'application/json' })).rejects.toMatchObject({ code: 'JSON_DEPTH_EXCEEDED' });
    await expect(parseSource(Buffer.from('[1,2]'), { fileName: 'source.json', mimeType: 'application/json' })).rejects.toMatchObject({ code: 'JSON_ROW_INVALID' });
  });

  it('lists hidden XLSX sheets, selects one, and reads cached formula values only', async () => {
    const workbook = new ExcelJS.Workbook(); const products = workbook.addWorksheet('Products'); const hidden = workbook.addWorksheet('Internal'); hidden.state = 'veryHidden';
    products.addRow(['sku', 'calculated']); products.addRow(['A', { formula: '1+1', result: 2 }]); hidden.addRow(['secret']);
    const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
    await expect(parseSource(bytes, { fileName: 'source.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })).rejects.toMatchObject({ code: 'XLSX_SHEET_REQUIRED' });
    const result = await parseSource(bytes, { fileName: 'source.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', selectedSheet: 'Products' });
    expect(result.sheets).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'Internal', state: 'veryHidden' })]));
    expect(result.rows).toEqual([{ sku: 'A', calculated: '2' }]);
    expect(result.formulaCells).toBe(1);
  });

  it('round-trips generated CSV cells through the finite-state parser', async () => {
    await fc.assert(fc.asyncProperty(fc.array(fc.array(fc.string({ maxLength: 30 }), { minLength: 2, maxLength: 5 }), { minLength: 1, maxLength: 20 }), async (rows) => {
      const width = rows[0]?.length ?? 2; const rectangular = rows.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? ''));
      const headers = Array.from({ length: width }, (_, index) => `field_${index}`);
      const encode = (value: string) => /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
      const csv = [headers, ...rectangular].map((row) => row.map(encode).join(',')).join('\n');
      const parsed = await parseSource(Buffer.from(csv), csvOptions);
      expect(parsed.rows.map((row) => headers.map((header) => row[header] ?? ''))).toEqual(rectangular.filter((row) => row.some((value) => value !== '')).map((row) => row.map((value) => value === '' ? '' : value)));
    }), { numRuns: 100 });
  });

  it('uses typed parser errors', () => {
    expect(new SourceParseError('X', 'message')).toBeInstanceOf(Error);
  });

  it('streams quoted CSV rows across arbitrary chunk boundaries', async () => {
    const text = 'sku,title\r\nA,"first\nproduct"\r\nB,second\r\n';
    const stream = Readable.from(Array.from(text).map((character) => Buffer.from(character)));
    const rows = []; for await (const row of streamDelimitedRows(stream, { format: 'csv' })) rows.push(row);
    expect(rows).toEqual([{ sku: 'A', title: 'first\nproduct' }, { sku: 'B', title: 'second' }]);
  });
});
