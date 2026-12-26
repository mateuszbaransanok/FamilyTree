const MAX_ZOOM = 8;

const largestCrop = ({ w, h }) => Math.min(w, h);

/** A crop is a centre (x, y) and a side in photo pixels. It never leaves the photo. */
export function clamp(image, { x, y, side }) {
  const full = largestCrop(image);
  const size = Math.min(full, Math.max(full / MAX_ZOOM, side));
  const inside = (value, max) => Math.min(max - size / 2, Math.max(size / 2, value));
  return { x: inside(x, image.w), y: inside(y, image.h), side: size };
}

/** The frame point (u, v from 0 to 1) stays in place. */
export function zoomAt(image, crop, side, u = 0.5, v = 0.5) {
  const next = clamp(image, { ...crop, side });
  const change = crop.side - next.side;
  return clamp(image, { x: crop.x + (u - 0.5) * change, y: crop.y + (v - 0.5) * change, side: next.side });
}

/** The slider from 0 to 100 zooms evenly, so the scale is logarithmic. */
export const sliderToSide = (image, value) => largestCrop(image) / MAX_ZOOM ** (value / 100);
export const sideToSlider = (image, side) => (Math.log(largestCrop(image) / side) / Math.log(MAX_ZOOM)) * 100;
