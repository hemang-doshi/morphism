import { describe, expect, it } from 'vitest';

import {
  decryptProviderSecret,
  decryptRetainedBytes,
  detectSensitiveValue,
  encryptProviderSecret,
  encryptRetainedBytes,
  maskSensitiveValue,
  neutralizeSpreadsheetCell,
  parseMasterKey,
  safeFileName,
} from './index.js';

describe('file and value security helpers', () => {
  it('normalizes traversal filenames without retaining path components', () => {
    expect(safeFileName('../../etc/passwd.xlsx')).toBe('passwd.xlsx');
    expect(safeFileName('..\\..\\evil<script>.csv')).not.toContain('<');
  });

  it('blocks secrets and masks personal data', () => {
    expect(detectSensitiveValue('password=correct-horse-battery-staple')[0]).toMatchObject({
      kind: 'secret',
      blocksExternalTransmission: true,
    });
    expect(maskSensitiveValue('person@example.com', 'email').value).toBe('<EMAIL>');
    expect(maskSensitiveValue('4111 1111 1111 1111', 'card').value).toBe('<PAYMENT_CARD>');
    expect(detectSensitiveValue('2026-07-10', 'available_on')).toEqual([]);
    expect(detectSensitiveValue('8901000000012', 'barcode')).toEqual([]);
  });

  it('neutralizes spreadsheet formulas without changing ordinary values', () => {
    expect(neutralizeSpreadsheetCell('=HYPERLINK("https://evil")')).toBe(
      '\'=HYPERLINK("https://evil")',
    );
    expect(neutralizeSpreadsheetCell('ordinary')).toBe('ordinary');
    expect(neutralizeSpreadsheetCell('')).toBe('');
    expect(neutralizeSpreadsheetCell('   ')).toBe('   ');
  });

  it('encrypts retained bytes with authenticated AES-256-GCM', () => {
    const key = parseMasterKey('00'.repeat(32));
    const encrypted = encryptRetainedBytes(Buffer.from('private source'), key);
    expect(encrypted.toString()).not.toContain('private source');
    expect(decryptRetainedBytes(encrypted, key).toString()).toBe('private source');
    encrypted[encrypted.length - 1] = encrypted.at(-1)! ^ 1;
    expect(() => decryptRetainedBytes(encrypted, key)).toThrow(/authentication/);
  });

  it('uses a domain-separated authenticated envelope for provider secrets', () => {
    const key = Buffer.alloc(32, 9);
    const payload = encryptProviderSecret('sk-local-secret', key);
    expect(payload.includes(Buffer.from('sk-local-secret'))).toBe(false);
    expect(decryptProviderSecret(payload, key)).toBe('sk-local-secret');
    expect(() => decryptRetainedBytes(payload, key)).toThrow();
  });
});
