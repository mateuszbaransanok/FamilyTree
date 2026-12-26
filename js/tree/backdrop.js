// Background: a tree with roots. It trembles slightly where the cursor passes and soon settles.
import { drawTree } from './backdrop-draw.js';
import { shape } from './backdrop-shape.js';

const REACH = 150;
const MAX_SHIFT = 3;
const CALMING = 0.94;
const MARGIN = 40;
const LEAF_SPACE = 30;

const smoothStep = (x) => x * x * (3 - 2 * x);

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
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  let tree = null;
  let dots = [];
  let scale = 1;
  let frame = 0;
  let target = null;
  let mouse = null;

  const draw = () => {
    if (!tree) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = context.strokeStyle = getComputedStyle(canvas).color;
    drawTree(context, tree, dots, scale);
  };

  /** Draws frames only while something is trembling. */
  const shake = (time) => {
    for (const dot of dots) {
      dot.shake = dot.shake * CALMING < 0.02 ? 0 : dot.shake * CALMING;
      dot.dx = Math.sin(time * dot.speed + dot.phase) * MAX_SHIFT * dot.shake;
      dot.dy = Math.cos(time * dot.speed * 1.13 + dot.phase) * MAX_SHIFT * dot.shake;
    }
    draw();
    frame = dots.some((dot) => dot.shake) ? requestAnimationFrame(shake) : 0;
  };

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
    dots = tree.points.map((p, i) => ({
      x: left + width / 2 + (p.x - (x0 + x1) / 2) * scale,
      y: top + height / 2 + (p.y - (y0 + y1) / 2) * scale,
      dx: 0,
      dy: 0,
      shake: 0,
      speed: 0.016 + (i % 7) * 0.0021,
      phase: i * 2.4,
    }));
    draw();
  };

  const onMove = ({ pointerType, clientX: x, clientY: y, target: under }) => {
    if (pointerType !== 'mouse' || reducedMotion.matches) return;
    const speed = mouse ? Math.min(1, Math.hypot(x - mouse.x, y - mouse.y) / 14) : 0;
    mouse = { x, y };
    if (!speed || under.closest?.('.panel,.top,dialog')) return;
    for (const dot of dots) {
      const closeness = 1 - Math.hypot(dot.x - x, dot.y - y) / REACH;
      if (closeness > 0) dot.shake = Math.max(dot.shake, smoothStep(closeness) * speed);
    }
    frame ||= requestAnimationFrame(shake);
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
