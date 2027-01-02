import { tr } from '../i18n/i18n.js';

/** Photos of people are squares of this side, in pixels. */
export const PHOTO_SIDE = 256;

const urls = new Map();

function toBlobUrl(dataUrl) {
  const [head, body] = dataUrl.split(',');
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: head.slice(5, head.indexOf(';')) }));
}

/** Photos are stored in the file as text. A blob: address can be opened in a new tab. */
export function photoUrl(dataUrl) {
  if (!dataUrl) return '';
  if (!urls.has(dataUrl)) urls.set(dataUrl, toBlobUrl(dataUrl));
  return urls.get(dataUrl);
}

export const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export const openImage = (file) =>
  createImageBitmap(file).catch(() => {
    throw new Error(tr`This photo cannot be opened. Save it as JPG or PNG.`);
  });

export const toJpeg = (canvas, quality = 0.82) =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

/** A square of PHOTO_SIDE from the middle of a picture at `url`, as JPEG. */
export async function squarePhoto(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(tr`This photo cannot be opened. Save it as JPG or PNG.`);
  const bitmap = await openImage(await response.blob());
  const side = Math.min(bitmap.width, bitmap.height);
  const { canvas, context } = whiteCanvas(PHOTO_SIDE, PHOTO_SIDE);
  const [x, y] = [(bitmap.width - side) / 2, (bitmap.height - side) / 2];
  context.drawImage(bitmap, x, y, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
  return toJpeg(canvas);
}

/** A white background, because JPEG has no transparency. */
export function whiteCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = 'high';
  return { canvas, context };
}
