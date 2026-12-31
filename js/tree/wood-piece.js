// A sharp piece of the illustrated tree, to be put over the picture of the whole one.
import { fillWood } from './wood.js';
import { treeIn } from './wood-parts.js';

/** The same as of .wood in css/tree.css. */
const OPACITY = 0.42;
const STEPS = 4; // how many different zooms the pieces are drawn for, on the way to twice the size

/** The zoom for which a piece is drawn, close to the present one. */
export const levelOf = (scale) => 2 ** (Math.round(Math.log2(scale) * STEPS) / STEPS);

/** Pixels for one point of the screen: as many as it has, because more could not be seen. */
export const densityNow = () => Math.min(devicePixelRatio, 3);

/** Draws what is in the rectangle from (x, y), which gets `width` × `height` pixels, `detail` for every point of the tree. `parts`: { wood, dots, boxes }, see wood-parts.js, `box`: the element with the canvas, which has the colours. */
export function drawPiece(canvas, parts, { x, y, width, height, detail }, box) {
  Object.assign(canvas, { width, height });
  const bounds = { x0: x, x1: x + width / detail, y0: y, y1: y + height / detail };
  Object.assign(canvas.style, {
    left: `${x}px`,
    top: `${y}px`,
    width: `${width / detail}px`,
    height: `${height / detail}px`,
  });
  const { wood, dots } = parts;
  const { color, backgroundColor } = getComputedStyle(box);
  fillWood(canvas, { wood, bounds }, color, { dots, tree: treeIn(bounds, wood, parts) });
  const context = canvas.getContext('2d');
  const cover = (how, fill, alpha) => {
    Object.assign(context, { globalCompositeOperation: how, fillStyle: fill, globalAlpha: alpha });
    context.fillRect(0, 0, width, height);
  };
  cover('destination-in', '#000', OPACITY);
  cover('destination-over', backgroundColor, 1); // hides what is below
}
