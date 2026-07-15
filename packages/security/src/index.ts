import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { basename, extname } from 'node:path';

export type SensitiveKind =
  | 'secret'
  | 'email'
  | 'phone'
  | 'payment_card'
  | 'government_id'
  | 'bank_account'
  | 'name'
  | 'address';
export type Detection = {
  kind: SensitiveKind;
  confidence: 'high' | 'medium';
  token: string;
  blocksExternalTransmission: boolean;
};

const secretPatterns: RegExp[] = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:api[_-]?key|access[_-]?token|password|passwd|secret)\s*[:=]\s*[^\s,;]{8,}/i,
  /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s]+/i,
];

function luhn(value: string): boolean {
  let sum = 0;
  let alternate = false;
  for (let index = value.length - 1; index >= 0; index -= 1) {
    let digit = Number(value[index]);
    if (alternate) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

export function detectSensitiveValue(value: unknown, fieldName = ''): Detection[] {
  const text = typeof value === 'string' ? value : String(value ?? '');
  const detections: Detection[] = [];
  const add = (
    kind: SensitiveKind,
    confidence: 'high' | 'medium',
    token: string,
    blocksExternalTransmission = false,
  ) => {
    if (!detections.some((item) => item.kind === kind))
      detections.push({ kind, confidence, token, blocksExternalTransmission });
  };
  if (secretPatterns.some((pattern) => pattern.test(text))) add('secret', 'high', '<SECRET>', true);
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(text)) add('email', 'high', '<EMAIL>');
  const phoneHint = /phone|mobile|telephone|tel(?:ephone)?_?(?:no|number)?|contact_?number/i.test(
    fieldName,
  );
  const normalizedPhone = text.replace(/[\s()-]/g, '');
  if (
    (phoneHint || text.trim().startsWith('+')) &&
    (/^(?:\+?91)?[6-9]\d{9}$/.test(normalizedPhone) || /^\+[1-9]\d{7,14}$/.test(normalizedPhone))
  )
    add('phone', 'medium', '<PHONE>');
  const card = text.replace(/[\s-]/g, '');
  const cardHint = /card|payment|credit|debit|pan_?(?:no|number)?/i.test(fieldName);
  if ((cardHint || /[\s-]/.test(text)) && /^\d{13,19}$/.test(card) && luhn(card))
    add('payment_card', 'high', '<PAYMENT_CARD>');
  if (
    /\b\d{4}\s?\d{4}\s?\d{4}\b/.test(text) &&
    /aadhaar|aadhar|government|national/i.test(fieldName)
  )
    add('government_id', 'medium', '<GOVERNMENT_ID>');
  if (/iban|bank.?account|account.?number/i.test(fieldName) && /^[A-Z0-9 -]{8,34}$/i.test(text))
    add('bank_account', 'medium', '<BANK_ACCOUNT>');
  if (
    /^(?:full_?name|customer_?name|contact_?name|person_?name)$/i.test(fieldName) &&
    /^[\p{L}][\p{L} .'-]{2,100}$/u.test(text)
  )
    add('name', 'medium', '<NAME>');
  if (/address|street|postcode|postal.?code/i.test(fieldName) && text.length > 5)
    add('address', 'medium', '<ADDRESS>');
  return detections;
}

export function maskSensitiveValue(
  value: unknown,
  fieldName = '',
): { value: unknown; detections: Detection[] } {
  const detections = detectSensitiveValue(value, fieldName);
  const blocking = detections.find((item) => item.kind === 'secret');
  const personal = detections[0];
  return { value: blocking?.token ?? personal?.token ?? value, detections };
}

export function safeFileName(input: string): string {
  const raw = [...basename(input.normalize('NFKC'))]
    .filter((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
    .join('')
    .trim();
  const extension = extname(raw).toLowerCase();
  const stem = raw
    .slice(0, Math.max(0, raw.length - extension.length))
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 120);
  return `${stem || 'upload'}${extension.replace(/[^.a-z0-9]/g, '')}`;
}

export function neutralizeSpreadsheetCell(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return isSpreadsheetFormulaCell(value) ? `'${value}` : value;
}

export function isSpreadsheetFormulaCell(value: string): boolean {
  let index = 0;
  while (index < value.length) {
    const character = value[index]!;
    const code = character.charCodeAt(0);
    if (!/\s/.test(character) && code >= 32 && code !== 127) break;
    index += 1;
  }
  return index < value.length && '=+-@'.includes(value[index]!);
}

const ENCRYPTION_MAGIC = Buffer.from('MRPHENC1', 'ascii');
const ENCRYPTION_AAD = Buffer.from('morphism.retained.v1', 'utf8');
const SECRET_MAGIC = Buffer.from('MRPHKEY1', 'ascii');
const SECRET_AAD = Buffer.from('morphism.provider-secret.v1', 'utf8');

export function parseMasterKey(value: string): Buffer {
  const key = /^[a-f0-9]{64}$/i.test(value)
    ? Buffer.from(value, 'hex')
    : Buffer.from(value, 'base64');
  if (key.length !== 32)
    throw new Error('MORPHISM_MASTER_KEY must encode exactly 32 bytes as hex or base64.');
  return key;
}

export function masterKeyFromEnvironment(): Buffer | undefined {
  const value = process.env.MORPHISM_MASTER_KEY;
  return value ? parseMasterKey(value) : undefined;
}

export function encryptRetainedBytes(plainText: Buffer, key: Buffer): Buffer {
  if (key.length !== 32) throw new Error('AES-256-GCM requires a 32-byte key.');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(ENCRYPTION_AAD);
  const encrypted = Buffer.concat([cipher.update(plainText), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([ENCRYPTION_MAGIC, nonce, tag, encrypted]);
}

export function decryptRetainedBytes(payload: Buffer, key: Buffer): Buffer {
  if (
    key.length !== 32 ||
    payload.length < ENCRYPTION_MAGIC.length + 28 ||
    !payload.subarray(0, ENCRYPTION_MAGIC.length).equals(ENCRYPTION_MAGIC)
  )
    throw new Error('Encrypted retained artifact is invalid.');
  const nonce = payload.subarray(8, 20);
  const tag = payload.subarray(20, 36);
  const encrypted = payload.subarray(36);
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, nonce);
    decipher.setAAD(ENCRYPTION_AAD);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  } catch {
    throw new Error('Encrypted retained artifact failed authentication.');
  }
}

export function encryptProviderSecret(secret: string, key: Buffer): Buffer {
  if (key.length !== 32) throw new Error('AES-256-GCM requires a 32-byte key.');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(SECRET_AAD);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([SECRET_MAGIC, nonce, cipher.getAuthTag(), encrypted]);
}

export function decryptProviderSecret(payload: Buffer, key: Buffer): string {
  if (key.length !== 32 || payload.length < 37 || !payload.subarray(0, 8).equals(SECRET_MAGIC))
    throw new Error('Encrypted provider secret is invalid.');
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, payload.subarray(8, 20));
    decipher.setAAD(SECRET_AAD);
    decipher.setAuthTag(payload.subarray(20, 36));
    return Buffer.concat([decipher.update(payload.subarray(36)), decipher.final()]).toString(
      'utf8',
    );
  } catch {
    throw new Error('Encrypted provider secret failed authentication.');
  }
}
