export interface PreparedImage {
  dataUrl: string;
  base64Data: string;
  mimeType: string;
  width: number;
  height: number;
  sizeKb: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar di browser.'));
    img.src = src;
  });
}

/**
 * Compresses and optionally rotates an image file or dataUrl in the browser
 * so mobile camera photos (4-10 MB) shrink to ~180-300 KB while keeping text sharp.
 */
export async function processImageInBrowser(
  source: File | string,
  rotationDeg = 0,
  maxDimension = 1200,
  quality = 0.78
): Promise<PreparedImage> {
  const srcUrl =
    typeof source === 'string'
      ? source
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
          reader.readAsDataURL(source);
        });

  const img = await loadImage(srcUrl);
  const normalizedRot = ((rotationDeg % 360) + 360) % 360;
  const swapSides = normalizedRot === 90 || normalizedRot === 270;

  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  const drawW = Math.round(naturalW * scale);
  const drawH = Math.round(naturalH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = swapSides ? drawH : drawW;
  canvas.height = swapSides ? drawW : drawH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung Canvas 2D untuk kompresi gambar.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normalizedRot * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  const mimeType = 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, quality);
  const base64Data = dataUrl.split(',')[1] || '';
  const sizeKb = Math.round((base64Data.length * 3) / 4 / 1024);

  return {
    dataUrl,
    base64Data,
    mimeType,
    width: canvas.width,
    height: canvas.height,
    sizeKb,
  };
}
