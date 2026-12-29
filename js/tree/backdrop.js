// Background: a tree with roots. It trembles slightly where the cursor passes and soon settles.
import { drawTree } from './backdrop-draw.js';
import { shape } from './backdrop-shape.js';
import { trembling } from './tremble.js';

const MARGIN = 40;
const LEAF_SPACE = 30;

function plant(ratio) {
  const tree = shape(ratio);
  const xs = tree.points.map((p) => p.x);
  const ys = tree.points.map((p) => p.y);
  return {
    ...tree,
    ratio,
    x0: Math.min(...xs),
    x1: Math.max(...xs),
    y0: Math.min(...ys),
    y1: Math.max(...ys),
  };
}

/** Returns a function that centres the tree in the given place, or in the window without one. */
export function backdrop() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  canvas.className = 'backdrop';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  let tree = null;
  let dots = [];
  let scale = 1;
  let target = null;

  const draw = () => {
    if (!tree) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = context.strokeStyle = getComputedStyle(canvas).color;
    drawTree(context, tree, dots, scale);
  };

  const wind = trembling(draw);

  const place = () => {
    const whole = { left: 0, top: 0, width: innerWidth, height: innerHeight };
    const { left, top, width, height } = target?.isConnected ? target.getBoundingClientRect() : whole;
    if (!width || !height) return;
    const ratio = Math.round((width / height) * 20) / 20;
    if (ratio !== tree?.ratio) tree = plant(ratio);
    const pixels = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * pixels;
    canvas.height = innerHeight * pixels;
    context.setTransform(pixels, 0, 0, pixels, 0, 0);
    const { x0, x1, y0, y1 } = tree;
    scale = Math.min((width - MARGIN) / (x1 - x0 + LEAF_SPACE), (height - MARGIN) / (y1 - y0 + LEAF_SPACE));
    dots = wind.plant(
      tree.points.map((p) => ({
        x: left + width / 2 + (p.x - (x0 + x1) / 2) * scale,
        y: top + height / 2 + (p.y - (y0 + y1) / 2) * scale,
      })),
    );
    draw();
  };

  const isHidden = () => !canvas.getClientRects().length; // the view “Tree” has its own one
  const onMove = (event) => {
    if (isHidden() || event.target.closest?.('.panel,.top,dialog')) return;
    wind.follow(event, { placeOf: (x, y) => ({ x, y }) });
  };

  const resized = new ResizeObserver(place);
  addEventListener('resize', place);
  addEventListener('pointermove', onMove, { passive: true });
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });
  place();
  return (el = null) => {
    resized.disconnect();
    target = el;
    if (el) resized.observe(el);
    place();
  };
}
