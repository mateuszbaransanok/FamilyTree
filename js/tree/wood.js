// The illustrated tree on a canvas. All in one colour, like the background.
import { drawTree } from './backdrop-draw.js';

const SHARPNESS = 1.5;
const MAX_SIDE = 8000;
/** Phones have little memory for pictures. */
const MAX_AREA = { phone: 6e6, computer: 16e6 };

/** Draws the tree in the present size of the canvas. */
export function fillWood(canvas, { wood, bounds }, color) {
  const context = canvas.getContext('2d');
  const { unit } = wood;
  const scale = canvas.width / (bounds.x1 - bounds.x0);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.setTransform(scale, 0, 0, scale, -bounds.x0 * scale, -bounds.y0 * scale);
  context.fillStyle = context.strokeStyle = color;
  const dots = wood.points.map(({ x, y }) => ({ x: x * unit, y: y * unit, dx: 0, dy: 0 }));
  drawTree(context, wood, dots, unit);
}

/** Puts the tree behind the people. Returns a function that draws another layout, or nothing without wood. */
export function woodLayer(canvas) {
  let shown = null;
  const draw = () => shown && fillWood(canvas, shown, getComputedStyle(canvas).color);
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return (layout) => {
    shown = layout.wood ? layout : null;
    canvas.hidden = !shown;
    if (!shown) {
      canvas.width = canvas.height = 0;
      return;
    }
    const { x0, x1, y0, y1 } = layout.bounds;
    const [width, height] = [x1 - x0, y1 - y0];
    const area = matchMedia('(pointer: coarse)').matches ? MAX_AREA.phone : MAX_AREA.computer;
    const scale = Math.min(SHARPNESS, MAX_SIDE / Math.max(width, height), Math.sqrt(area / (width * height)));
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
