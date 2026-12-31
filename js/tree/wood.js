// The illustrated tree on a canvas. All in one colour, like the background, and it trembles like it.
import { drawTree, reachOfClump } from './backdrop-draw.js';
import { clamp } from './bough.js';
import { trembling } from './tremble.js';

const SHARPNESS = 1.5;
const MAX_SIDE = 8000;
/** Phones have little memory for pictures. */
const MAX_AREA = { phone: 6e6, computer: 16e6 };

const LEAF = 30; // how far a leaf reaches from its point, in units
/** Thin twigs move freely. The limbs hold people, so they hardly move. */
const FREE = 6;
const LEAST_EASE = 0.15;

const dotsOf = ({ points, unit }) => points.map(({ x, y }) => ({ x: x * unit, y: y * unit, dx: 0, dy: 0 }));

/** Draws the tree in the present size of the canvas. `area`: only this part of it, { left, top, width, height } in pixels of the canvas. */
export function fillWood(canvas, { wood, bounds }, color, { dots = dotsOf(wood), tree = wood, area } = {}) {
  const context = canvas.getContext('2d');
  const scale = canvas.width / (bounds.x1 - bounds.x0);
  const { left, top, width, height } = area ?? {
    left: 0,
    top: 0,
    width: canvas.width,
    height: canvas.height,
  };
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.beginPath();
  context.rect(left, top, width, height);
  context.clip();
  context.clearRect(left, top, width, height);
  context.setTransform(scale, 0, 0, scale, -bounds.x0 * scale, -bounds.y0 * scale);
  context.fillStyle = context.strokeStyle = color;
  drawTree(context, tree, dots, wood.unit);
  context.restore();
}

/** The edges of the places, with some room around. */
function boxAround(places, room) {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const { x, y } of places) {
    box.x0 = Math.min(box.x0, x - room);
    box.x1 = Math.max(box.x1, x + room);
    box.y0 = Math.min(box.y0, y - room);
    box.y1 = Math.max(box.y1, y + room);
  }
  return box;
}
const whole = (boxes) => ({
  x0: Math.min(...boxes.map(({ x0 }) => x0)),
  x1: Math.max(...boxes.map(({ x1 }) => x1)),
  y0: Math.min(...boxes.map(({ y0 }) => y0)),
  y1: Math.max(...boxes.map(({ y1 }) => y1)),
});
const touches = (a, b) => a.x0 <= b.x1 && a.x1 >= b.x0 && a.y0 <= b.y1 && a.y1 >= b.y0;

/** Puts the tree behind the people. Returns a function that draws another layout, or nothing without wood. */
export function woodLayer(canvas) {
  const isMovable = matchMedia('(any-hover: hover)').matches; // only a mouse moves the leaves, so a phone need not get ready for that
  let shown = null;
  let dots = [];
  let still = []; // the same without wind
  let boxes = []; // of the branches
  let around = []; // for each dot what changes with it: its leaves, and the branch up to the second dot on both sides
  const colorNow = () => getComputedStyle(canvas).color;
  const draw = () => shown && fillWood(canvas, shown, colorNow(), { dots });

  /** Only the part around the moving dots, because the whole tree would take too long for every frame. */
  const drawPart = (moving) => {
    const { wood, bounds } = shown;
    const room = LEAF * wood.unit;
    const box = whole(moving.map((dot) => around[dot.index]));
    const scale = canvas.width / (bounds.x1 - bounds.x0);
    const [left, top] = [(box.x0 - bounds.x0) * scale, (box.y0 - bounds.y0) * scale].map(Math.floor);
    const [right, bottom] = [(box.x1 - bounds.x0) * scale, (box.y1 - bounds.y0) * scale].map(Math.ceil);
    const near = dots.map(
      ({ x, y }) => x > box.x0 - room && x < box.x1 + room && y > box.y0 - room && y < box.y1 + room,
    );
    const tree = {
      points: wood.points,
      chains: wood.chains.filter((_, i) => touches(boxes[i], box)),
      leaves: wood.leaves.map((leaves) => leaves.filter(({ at }) => near[at])),
      clumps: wood.clumps.filter(({ at, size }) =>
        touches(boxAround([still[at]], reachOfClump(size) * wood.unit), box),
      ),
    };
    const area = { left, top, width: right - left, height: bottom - top };
    fillWood(canvas, shown, colorNow(), { dots, tree, area });
  };
  const wind = trembling(drawPart);

  const followMouse = () =>
    canvas.closest('.tree').addEventListener(
      'pointermove',
      (event) => {
        if (!shown) return;
        const { left, top, width } = canvas.getBoundingClientRect();
        const { wood, bounds } = shown;
        const scale = width / (bounds.x1 - bounds.x0);
        wind.follow(event, {
          placeOf: (x, y) => ({ x: (x - left) / scale + bounds.x0, y: (y - top) / scale + bounds.y0 }),
          scale,
          easeOf: (i) => clamp(FREE / wood.points[i].w, LEAST_EASE, 1),
        });
      },
      { passive: true },
    );
  if (isMovable) followMouse();
  new MutationObserver(draw).observe(document.documentElement, { attributeFilter: ['data-theme'] });

  /** What the wind needs to know about every dot. */
  const measure = ({ points, chains, unit }) => {
    boxes = chains.map((chain) => {
      const thickest = Math.max(...chain.map((i) => points[i].w));
      return boxAround(
        chain.map((i) => dots[i]),
        (thickest + 2) * unit,
      );
    });
    around = dots.map((dot) => boxAround([dot], LEAF * unit));
    for (const chain of chains)
      chain.forEach((i, k) => {
        const near = chain.slice(Math.max(0, k - 2), k + 3);
        const thickest = Math.max(...near.map((j) => points[j].w));
        around[i] = whole([
          around[i],
          boxAround(
            near.map((j) => dots[j]),
            (thickest + 2) * unit,
          ),
        ]);
      });
  };

  const isDrawn = ({ wood, bounds }) =>
    shown?.wood === wood && Object.entries(bounds).every(([edge, place]) => shown.bounds[edge] === place);

  return (layout) => {
    if (layout.wood && isDrawn(layout)) return;
    shown = layout.wood ? layout : null;
    canvas.hidden = !shown;
    dots = still = shown ? dotsOf(shown.wood) : [];
    if (isMovable) dots = wind.plant(dots);
    if (!shown) {
      canvas.width = canvas.height = 0;
      return;
    }
    if (isMovable) measure(layout.wood);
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
