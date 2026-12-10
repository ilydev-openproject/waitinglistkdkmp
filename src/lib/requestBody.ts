export class RequestBodyError extends Error {
  constructor(message: string, readonly status: 400 | 413) {
    super(message);
    this.name = 'RequestBodyError';
  }
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BASE64_LENGTH = 8 * 1024 * 1024;

export function validateImageData(input: unknown): void {
  if (typeof input !== 'string' || !input.trim()) return;
  const value = input.trim();
  const match = value.match(/^data:([^;,]+);base64,(.+)$/i);
  const mimeType = match ? match[1].toLowerCase() : 'image/jpeg';
  const base64Data = match ? match[2] : value;

  if (!ALLOWED_IMAGE_TYPES.has(mimeType) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Data)) {
    throw new RequestBodyError('Foto harus berupa JPEG, PNG, atau WebP yang valid.', 400);
  }
  if (base64Data.length > MAX_IMAGE_BASE64_LENGTH) {
    throw new RequestBodyError('Ukuran foto terlalu besar. Kompres foto lalu coba lagi.', 413);
  }
}

export async function readJsonBody(req: Request, maxBytes: number): Promise<unknown> {
  const declaredLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new RequestBodyError('Ukuran data terlalu besar.', 413);
  }

  if (!req.body) throw new RequestBodyError('Isi permintaan tidak ditemukan.', 400);

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new RequestBodyError('Ukuran data terlalu besar.', 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new RequestBodyError('Format JSON tidak valid.', 400);
  }
}
