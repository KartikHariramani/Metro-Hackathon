import crypto from 'crypto';

export function generateNumericOtp(digits = 6): string {
  const max = Math.pow(10, digits);
  return String(crypto.randomInt(0, max)).padStart(digits, '0');
}

export function normalizeOtpInput(raw: unknown): string {
  return String(raw ?? '').replace(/[\s-]+/g, '').trim();
}

export function hashToken(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateHumanId(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randomPart}`;
}
