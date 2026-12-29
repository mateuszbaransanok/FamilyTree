// What every picture of the family needs: a canvas of a size the device can draw, fonts, photos and texts.
import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { initials } from '../ui/avatar.js';
import { iconPath } from '../ui/icons.js';
import { PHOTO_SIDE, photoUrl, whiteCanvas } from '../ui/images.js';
import { linesOfText } from './text-lines.js';

export const HEAD = "'Bricolage Grotesque', system-ui, sans-serif";
export const BODY = 'Figtree, system-ui, sans-serif';

/** Of the photos of people, in points of the tree. */
export const RADIUS = 34;

const MAX_SIDE = 16000;
/**
 * `sharpness`: how many pixels a point of the tree takes at most, in the best quality as many as show the photos in their own size.
 * `areas`: the largest pictures in pixels, the next one for a device that refuses the one before.
 */
export const QUALITIES = {
  preview: { sharpness: 2, areas: { phone: [16e6], computer: [60e6] } },
  best: {
    sharpness: PHOTO_SIDE / (2 * RADIUS),
    areas: { phone: [64e6, 16e6], computer: [256e6, 60e6] },
  },
};

/** How many pixels a point of the tree takes. */
export function scaleFor(width, height, { sharpness, maxArea }) {
  return Math.min(sharpness, MAX_SIDE / Math.max(width, height), Math.sqrt(maxArea / (width * height)));
}

/** A canvas too large for the device stays empty, without any error. */
function isDrawn(context) {
  try {
    return context.getImageData(0, 0, 1, 1).data[3] === 255;
  } catch {
    return false;
  }
}

/** `edges`: { x0, x1, y0, y1 }, the part of the plane to draw. `photoSide`: how large the photos of people are on it, in pixels. */
export function canvasFor({ x0, x1, y0, y1 }, quality) {
  const [width, height] = [x1 - x0, y1 - y0];
  const { sharpness, areas } = QUALITIES[quality];
  const isPhone = matchMedia('(pointer: coarse)').matches;
  for (const maxArea of isPhone ? areas.phone : areas.computer) {
    const scale = scaleFor(width, height, { sharpness, maxArea });
    const { canvas, context } = whiteCanvas(Math.floor(width * scale), Math.floor(height * scale));
    if (isDrawn(context)) {
      context.scale(scale, scale);
      context.translate(-x0, -y0);
      context.textAlign = 'center';
      return { canvas, context, photoSide: Math.round(2 * RADIUS * scale) };
    }
    canvas.width = canvas.height = 0;
  }
  throw new Error(tr`The picture could not be made. Choose fewer people and try again.`);
}

/** A photo that does not open is replaced with initials, as if there was none. */
async function openPhoto(p) {
  const image = new Image();
  image.src = photoUrl(p.photo);
  try {
    await image.decode();
    return [p.id, image];
  } catch {
    return [p.id, null];
  }
}

/** With the letters of these people, so that the right part of each font is there. Without the internet the font of the device is used. */
function loadFonts(fonts, people) {
  const letters = [...new Set(people.flatMap((p) => [...fullName(p), ...lifespan(p)]))].join('');
  return Promise.all(fonts.map((font) => document.fonts.load(font, letters))).catch(() => {});
}

/** Loads the fonts and returns the photos: ID → image. */
export async function prepare(people, fonts) {
  const [photos] = await Promise.all([
    Promise.all(people.filter((p) => p.photo).map(openPhoto)),
    loadFonts(Object.values(fonts), people),
  ]);
  return new Map(photos);
}

export function circle(context, x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
}

/** A photo in a circle, or initials without it. */
export function drawPortrait(context, p, { x, y, radius, photo, font, back, front }) {
  circle(context, x, y, radius);
  context.fillStyle = back;
  context.fill();
  context.save();
  const letters = initials(p);
  if (photo) {
    context.clip();
    context.drawImage(photo, x - radius, y - radius, radius * 2, radius * 2);
  } else if (letters) {
    context.fillStyle = front;
    context.font = font;
    context.textBaseline = 'middle';
    context.fillText(letters, x, y + 1);
  } else {
    const size = radius * 2 * 0.56;
    context.strokeStyle = front;
    context.translate(x - size / 2, y - size / 2);
    context.scale(size / 24, size / 24);
    context.lineWidth = 2;
    context.lineCap = context.lineJoin = 'round';
    context.stroke(new Path2D(iconPath('person')));
  }
  context.restore();
}

/** Returns the lines of a text that fits in `width`. */
export function linesFor(context, text, { font, width, maxLines = 2 }) {
  context.font = font;
  return linesOfText(text || '', (line) => context.measureText(line).width <= width, maxLines);
}
