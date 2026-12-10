import { decryptSecret, encryptSecret } from './crypto';
import { normalizeDesil } from './desil';
import { digitsOnly } from './validators';

const CEKBANSOS_BASE = 'https://cekbansos.kemensos.go.id';
const BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface ChallengePayload {
  token: string;
  cookies: string;
  createdAt: number;
}

function extractSetCookies(res: Response): string[] {
  const headersAny = res.headers as unknown as { getSetCookie?: () => string[] };
  if (typeof headersAny.getSetCookie === 'function') {
    return headersAny.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

function mergeCookies(existing: string, setCookies: string[]): string {
  const jar = new Map<string, string>();
  for (const part of existing.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      jar.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
    }
  }
  for (const raw of setCookies) {
    const first = raw.split(';')[0] || '';
    const idx = first.indexOf('=');
    if (idx > 0) {
      jar.set(first.slice(0, idx).trim(), first.slice(idx + 1).trim());
    }
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;/gi, "'");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * Fetch the public Cek Bansos page, capture its CSRF token, cookies, and CAPTCHA image,
 * and return an encrypted challengeToken for the human user to solve in the UI.
 */
export async function fetchCekBansosChallenge(): Promise<{
  captchaDataUrl: string;
  challengeToken: string;
}> {
  const pageRes = await fetch(`${CEKBANSOS_BASE}/`, {
    method: 'GET',
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });

  if (!pageRes.ok) {
    throw new Error(`Server Cek Bansos Kemensos merespons HTTP ${pageRes.status}.`);
  }

  let cookies = mergeCookies('', extractSetCookies(pageRes));
  const html = await pageRes.text();

  const tokenMatch =
    html.match(/name="_token"\s+value="([^"]+)"/i) ||
    html.match(/value="([^"]+)"\s+name="_token"/i);
  const token = tokenMatch?.[1] || '';
  if (!token) {
    throw new Error('Gagal membaca token formulir dari halaman Cek Bansos.');
  }

  const captchaMatch = html.match(/https?:\/\/cekbansos\.kemensos\.go\.id\/captcha\/flat\?[^"'\s]+/i) ||
    html.match(/\/captcha\/flat\?[^"'\s]+/i);
  const captchaPath = captchaMatch?.[0]
    ? captchaMatch[0].startsWith('http')
      ? captchaMatch[0]
      : `${CEKBANSOS_BASE}${captchaMatch[0]}`
    : `${CEKBANSOS_BASE}/captcha/flat?${Math.random().toString(36).slice(2, 10)}`;

  const imgRes = await fetch(captchaPath, {
    method: 'GET',
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'image/avif,image/webp,image/png,image/*,*/*;q=0.8',
      Referer: `${CEKBANSOS_BASE}/`,
      ...(cookies ? { Cookie: cookies } : {}),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });

  if (!imgRes.ok) {
    throw new Error(`Gagal memuat gambar CAPTCHA Cek Bansos (HTTP ${imgRes.status}).`);
  }

  cookies = mergeCookies(cookies, extractSetCookies(imgRes));
  const contentType = imgRes.headers.get('content-type') || 'image/png';
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const captchaDataUrl = `data:${contentType};base64,${buf.toString('base64')}`;

  const payload: ChallengePayload = {
    token,
    cookies,
    createdAt: Date.now(),
  };
  const challengeToken = encryptSecret(JSON.stringify(payload));

  return { captchaDataUrl, challengeToken };
}

/**
 * Submit a NIK + human-entered CAPTCHA to Cek Bansos and extract the Desil (1..10) from the response.
 */
export async function submitCekBansosCheck(params: {
  challengeToken: string;
  nik: string;
  captcha: string;
}): Promise<{
  ok: boolean;
  found: boolean;
  desil: string;
  message: string;
}> {
  const cleanNik = digitsOnly(params.nik);
  if (cleanNik.length !== 16) {
    throw new Error('NIK harus 16 digit untuk cek Desil.');
  }
  const cleanCaptcha = String(params.captcha || '').trim();
  if (!cleanCaptcha) {
    throw new Error('Masukkan huruf kode CAPTCHA terlebih dahulu.');
  }

  let parsed: ChallengePayload | null = null;
  try {
    parsed = JSON.parse(decryptSecret(params.challengeToken)) as ChallengePayload;
  } catch {
    parsed = null;
  }
  if (!parsed?.token || !parsed?.cookies) {
    throw new Error('Sesi CAPTCHA tidak valid atau kedaluwarsa. Muat ulang CAPTCHA.');
  }

  const formBody = new URLSearchParams({
    _token: parsed.token,
    nik_input: cleanNik,
    captcha: cleanCaptcha,
  });

  let currentUrl = `${CEKBANSOS_BASE}/cekbansos_nik`;
  let cookies = parsed.cookies;
  let res = await fetch(currentUrl, {
    method: 'POST',
    headers: {
      'User-Agent': BROWSER_UA,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      Origin: CEKBANSOS_BASE,
      Referer: `${CEKBANSOS_BASE}/`,
      Cookie: cookies,
    },
    body: formBody.toString(),
    redirect: 'manual',
    signal: AbortSignal.timeout(20000),
  });

  // Follow redirects manually so updated session cookies are preserved
  for (let hop = 0; hop < 4 && res.status >= 300 && res.status < 400; hop++) {
    cookies = mergeCookies(cookies, extractSetCookies(res));
    const loc = res.headers.get('location');
    if (!loc) break;
    currentUrl = loc.startsWith('http') ? loc : `${CEKBANSOS_BASE}${loc}`;
    res = await fetch(currentUrl, {
      method: 'GET',
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        Referer: `${CEKBANSOS_BASE}/`,
        Cookie: cookies,
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });
  }

  const html = await res.text();
  const text = stripTags(html);
  const lower = text.toLowerCase();

  // Check for CAPTCHA / validation failure
  if (
    lower.includes('captcha') &&
    (lower.includes('salah') ||
      lower.includes('tidak sesuai') ||
      lower.includes('invalid') ||
      lower.includes('validation.captcha'))
  ) {
    return {
      ok: false,
      found: false,
      desil: '',
      message: 'Huruf kode CAPTCHA salah atau kedaluwarsa. Silakan muat ulang dan coba lagi.',
    };
  }

  if (lower.includes('csrf') || res.status === 419) {
    return {
      ok: false,
      found: false,
      desil: '',
      message: 'Sesi halaman Cek Bansos kedaluwarsa. Silakan muat ulang CAPTCHA.',
    };
  }

  // Look for Desil 1..10 in the rendered result
  const desilMatch =
    text.match(/\bdesil\s*(?:ke|-|:)?\s*(10|[1-9])\b/i) ||
    text.match(/\bdesil\b[^0-9]{0,25}(10|[1-9])\b/i);
  const desil = normalizeDesil(desilMatch?.[1] || '');

  if (desil) {
    return {
      ok: true,
      found: true,
      desil,
      message: `Hasil Cek Bansos: Desil ${desil} ditemukan untuk NIK ${cleanNik}.`,
    };
  }

  if (
    lower.includes('tidak ditemukan') ||
    lower.includes('tidak terdaftar') ||
    lower.includes('tidak terdapat')
  ) {
    return {
      ok: true,
      found: false,
      desil: '',
      message: `NIK ${cleanNik} tidak terdaftar / tidak ditemukan pada hasil Cek Bansos.`,
    };
  }

  // If still on form page without result
  if (html.includes('id="cek_peserta_nik"') && html.includes('id="captchaCode2"')) {
    return {
      ok: false,
      found: false,
      desil: '',
      message: 'Huruf kode CAPTCHA tidak cocok atau NIK tidak valid. Silakan muat ulang CAPTCHA.',
    };
  }

  return {
    ok: true,
    found: false,
    desil: '',
    message: 'Data Cek Bansos terbaca, namun angka Desil tidak ditemukan pada halaman hasil.',
  };
}
