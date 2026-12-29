// Draws the background of the cards in the picture, also a see-through or a frosted one.
const RADIUS = 18;
const SOFT = 6; // how many points of the tree one pixel of the blurred copy takes
/** Where the copy is drawn over itself, in its pixels. A filter of the canvas would be simpler, but Safari has none. */
const SHIFTS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [2, 2],
  [-2, 2],
  [2, -2],
  [-2, -2],
];

/** What is drawn so far, blurred. `edges`: the part of the plane on the canvas. */
export function blurredCopy(canvas, { x0, x1, y0, y1 }) {
  const layers = [0, 1].map(() => {
    const layer = document.createElement('canvas');
    layer.width = Math.ceil((x1 - x0) / SOFT);
    layer.height = Math.ceil((y1 - y0) / SOFT);
    return layer;
  });
  let [from, to] = layers;
  const { width, height } = from;
  const small = from.getContext('2d');
  small.imageSmoothingQuality = 'high';
  small.drawImage(canvas, 0, 0, width, height);
  for (let round = 0; round < 2; round++) {
    const context = to.getContext('2d');
    context.globalAlpha = 1;
    context.drawImage(from, 0, 0);
    SHIFTS.forEach(([dx, dy], i) => {
      context.globalAlpha = 1 / (i + 2); // so that all of them count the same
      context.drawImage(from, dx, dy);
    });
    [from, to] = [to, from];
  }
  return from;
}

/** `place`: { x, y, width, height }, `behind`: the blurred copy for a frosted card. */
export function drawBackground(context, colors, place, { style, behind, edges }) {
  const { x, y, width, height } = place;
  const outline = new Path2D();
  outline.roundRect(x, y, width, height, RADIUS);
  context.save();
  if (behind) {
    context.save();
    context.clip(outline);
    context.drawImage(behind, edges.x0, edges.y0, edges.x1 - edges.x0, edges.y1 - edges.y0);
    context.restore();
  }
  if (style.opacity === 1) {
    context.shadowColor = '#14403b26';
    context.shadowBlur = 16;
    context.shadowOffsetY = 4;
  }
  context.globalAlpha = style.opacity;
  context.fillStyle = colors[style.fill];
  context.fill(outline);
  context.restore();
  context.strokeStyle = colors[style.edge];
  context.lineWidth = style.edgeWidth;
  context.stroke(outline);
}
