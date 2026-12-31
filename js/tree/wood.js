// The illustrated tree on a canvas. All in one colour, like the background.
import { drawTree } from './backdrop-draw.js';
import { dotsOf } from './wood-parts.js';

const SHARPNESS = 1.5;
const MAX_SIDE = 8000;
/** Enough for the whole tree on the screen. Up close there are sharp tiles over it, see sharp-wood.js. */
const MAX_AREA = { phone: 2e6, computer: 4e6 };

/** Draws the tree in the present size of the canvas. `tree`: only a part of the wood, `dots`: its points, which the wind may move. */
export function fillWood(canvas, { wood, bounds }, color, { dots = dotsOf(wood), tree = wood } = {}) {
  const context = canvas.getContext('2d');
  const scale = canvas.width / (bounds.x1 - bounds.x0);
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.setTransform(scale, 0, 0, scale, -bounds.x0 * scale, -bounds.y0 * scale);
  context.fillStyle = context.strokeStyle = color;
  drawTree(context, tree, dots, wood.unit);
  context.restore();
}

/** Puts the tree behind the people. Returns a function that draws another layout, or nothing without wood. */
export function woodLayer(canvas) {
  const isPhone = matchMedia('(pointer: coarse)').matches;
  let shown = null;
  const draw = () => shown && fillWood(canvas, shown, getComputedStyle(canvas).color);
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });

  const isDrawn = ({ wood, bounds }) =>
    shown?.wood === wood && Object.entries(bounds).every(([edge, place]) => shown.bounds[edge] === place);

  return (layout) => {
    if (layout.wood && isDrawn(layout)) return;
    shown = layout.wood ? layout : null;
    canvas.hidden = !shown;
    if (!shown) {
      canvas.width = canvas.height = 0;
      return;
    }
    const { x0, x1, y0, y1 } = layout.bounds;
    const [width, height] = [x1 - x0, y1 - y0];
    const scale = Math.min(
      SHARPNESS,
      MAX_SIDE / Math.max(width, height),
      Math.sqrt(MAX_AREA[isPhone ? 'phone' : 'computer'] / (width * height)),
    );
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    Object.assign(canvas.style, {
      left: `${x0}px`,
      top: `${y0}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    draw();
  };
}
