import crypto from 'node:crypto';

function getSigningSecret(): string {
  const configuredSecret =
    process.env.AUTH_SECRET ||
    process.env.APP_ENCRYPTION_KEY ||
    process.env.GOOGLE_CLIENT_SECRET ||
    process.env.GAS_SECRET_TOKEN;
  if (configuredSecret?.trim()) return configuredSecret.trim();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET harus diatur di environment produksi.');
  }
  return 'kdkmp-dev-local-fallback-secret-change-in-prod';
}

function getAesKey(): Buffer {
  return crypto.createHash('sha256').update(getSigningSecret()).digest();
}

export function encryptSecret(plainText: string): string {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(cipherText: string): string {
  if (!cipherText) return '';
  if (!cipherText.startsWith('v1:')) {
    return cipherText;
  }
  const parts = cipherText.split(':');
  if (parts.length !== 4) return '';
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const data = Buffer.from(parts[3], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function signPayload(payloadB64: string): string {
  return crypto.createHmac('sha256', getAesKey()).update(payloadB64).digest('base64url');
}

export function verifySignature(payloadB64: string, sig: string): boolean {
  const expected = signPayload(payloadB64);
  if (expected.length !== sig.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
