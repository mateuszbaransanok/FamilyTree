const MAX_ZOOM = 8;

/** The width of the largest crop. `ratio`: how many times wider than high a crop is. */
const largestCrop = ({ w, h, ratio = 1 }) => Math.min(w, h * ratio);

/** A crop is a centre (x, y) and a side in photo pixels: its width. It never leaves the photo. */
export function keepInside(image, { x, y, side }) {
  const full = largestCrop(image);
  const size = Math.min(full, Math.max(full / MAX_ZOOM, side));
  const inside = (value, max, length) => Math.min(max - length / 2, Math.max(length / 2, value));
  const { w, h, ratio = 1 } = image;
  return { x: inside(x, w, size), y: inside(y, h, size / ratio), side: size };
}

/** The frame point (u, v from 0 to 1) stays in place. */
export function zoomAt(image, crop, side, u = 0.5, v = 0.5) {
  const next = keepInside(image, { ...crop, side });
  const change = crop.side - next.side;
  const { ratio = 1 } = image;
  return keepInside(image, {
    x: crop.x + (u - 0.5) * change,
    y: crop.y + ((v - 0.5) * change) / ratio,
    side: next.side,
  });
}

/** The slider from 0 to 100 zooms evenly, so the scale is logarithmic. */
export const sliderToSide = (image, value) => largestCrop(image) / MAX_ZOOM ** (value / 100);
export const sideToSlider = (image, side) => (Math.log(largestCrop(image) / side) / Math.log(MAX_ZOOM)) * 100;
