// Drawing the background tree. All in one colour, light and shade come from different opacity.
const MIN_HALF_WIDTH = 0.35;
/** A side branch starts wider than it is, but never as wide as the one it grows from. */
const COLLAR = 1.8;
const WOOD = 0.72;
const CLUMPS = 0.16;
/** The edge of a clump goes between these parts of its size, this many times. */
const [INNER, OUTER] = [0.72, 1.22];
const BUMPS = 5;
const SHADE = 0.3;
const SHADE_FROM = 5;
const GROOVE_SPACE = 9;
const BARK_FROM = 20;
const SHADE_STARTS = 6; // points in which the shade of a branch appears, so that its start is not seen on the one it grows from
const LEAST_TURN = 0.6; // of a leaf that already points the way the mouse goes
const TWIG_END = 0.3; // thin branches end almost in a point

/** Every point of a branch with its half width and the direction across it. */
function spine({ points }, dots, scale, chain) {
  const line = chain.map((i) => dots[i]);
  return line.map((at, k) => {
    const [from, to] = [line[Math.max(0, k - 1)], line[Math.min(line.length - 1, k + 1)]];
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const { w } = points[chain[k]];
    const isEnd = k === line.length - 1 && w < BARK_FROM;
    const width = k ? w * (isEnd ? TWIG_END : 1) : Math.min(w, points[chain[1]].w * COLLAR);
    return {
      x: at.x,
      y: at.y,
      half: Math.max(MIN_HALF_WIDTH, (width * scale) / 2),
      nx: (from.y - to.y) / length,
      ny: (to.x - from.x) / length,
    };
  });
}

/** The line that runs along the branch, `side` half widths away from its middle. */
const beside = (line, side) =>
  line.map(({ x, y, nx, ny, half }) => ({ x: x + nx * half * side, y: y + ny * half * side }));

/** A curve through the middles between the points, so that there are no corners. */
function curve(context, line) {
  for (let k = 1; k < line.length - 1; k++) {
    const [a, b] = [line[k], line[k + 1]];
    context.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
  context.lineTo(line.at(-1).x, line.at(-1).y);
}

/** The strip of a branch between two sides: -1 is its left edge, 1 the right one. Only for filling, which closes it by itself: with closePath() Chrome gets slower with every strip. */
function strip(context, line, left, right) {
  const [out, back] = [beside(line, left), beside(line, right).reverse()];
  context.moveTo(out[0].x, out[0].y);
  curve(context, out);
  context.lineTo(back[0].x, back[0].y);
  curve(context, back);
}

/** Broken, slightly wavy grooves. The thicker the wood, the more of them. */
function drawBark(context, { points, chains }, lines, scale) {
  context.globalCompositeOperation = 'destination-out';
  context.globalAlpha = 0.34;
  context.lineWidth = Math.max(0.7, 1.5 * scale);
  context.beginPath();
  chains.forEach((chain, n) => {
    const end = chain.findIndex((i, k) => k > 0 && points[i].w < BARK_FROM);
    const line = end < 0 ? lines[n] : lines[n].slice(0, end);
    if (line.length < 3) return;
    const count = Math.floor(points[chain[1]].w / GROOVE_SPACE);
    for (let g = 1; g < count; g++) {
      const side = (g / count) * 2 - 1;
      for (let k = g % 2; k < line.length - 1; k++) {
        if ((k * 5 + g * 3) % 7 === 0 || points[chain[k]].isHidden) continue;
        const [a, b] = [line[k], line[k + 1]];
        const [from, to] = [side + 0.07 * Math.sin(k * 2.1 + g), side + 0.07 * Math.sin(k * 2.1 + 2.1 + g)];
        const bend = side + 0.12 * Math.sin(k * 3.7 + g * 1.9);
        const half = (a.half + b.half) / 2;
        context.moveTo(a.x + a.nx * a.half * from, a.y + a.ny * a.half * from);
        context.quadraticCurveTo(
          (a.x + b.x) / 2 + a.nx * half * bend,
          (a.y + b.y) / 2 + a.ny * half * bend,
          b.x + b.nx * b.half * to,
          b.y + b.ny * b.half * to,
        );
      }
    }
  });
  context.stroke();
  context.globalCompositeOperation = 'source-over';
}

const clampPart = (part) => Math.min(1, Math.max(0, part));

/** From which point a branch can be told from the trunk that it starts in. */
const seenFrom = ({ points, chains }, n) =>
  n && points[chains[n][0]].isHidden
    ? Math.max(
        0,
        chains[n].findIndex((i) => !points[i].isHidden),
      )
    : 0;

/** Branches and roots: the whole shape first, then the side away from the light and the bark. */
function drawWood(context, tree, dots, scale) {
  const lines = tree.chains.map((chain) => spine(tree, dots, scale, chain));
  context.globalAlpha = WOOD;
  context.beginPath();
  lines.forEach((line) => strip(context, line, -1, 1));
  context.fill();

  context.globalAlpha = SHADE;
  context.beginPath();
  lines.forEach((line, n) => {
    if (line[1].half * 2 < SHADE_FROM) return;
    const start = seenFrom(tree, n);
    // The light comes from the top left.
    const isLitOnLeft = line[1].nx + line[1].ny < 0;
    const count = Math.min(SHADE_STARTS, line.length - 1);
    const shaded = line.map((dot, k) => ({ ...dot, half: dot.half * clampPart((k - start) / count) }));
    strip(context, shaded, isLitOnLeft ? 0.25 : -1, isLitOnLeft ? 1 : -0.25);
  });
  context.fill();
  drawBark(context, tree, lines, scale);
}

/** The angle of a leaf that the mouse brushed: it stays on its twig and turns the way the mouse went. */
function turned(angle, { bent, way }) {
  const aside = Math.cos(angle) * way.y - Math.sin(angle) * way.x;
  return angle + bent * Math.sign(aside || 1) * Math.max(LEAST_TURN, Math.abs(aside));
}

/** Leaves of one tone are one shape, which is much quicker than filling each of them. */
function drawLeaves(context, leaves, dots, scale, opacity) {
  context.globalAlpha = opacity;
  context.beginPath();
  for (const { at, angle, size, dx, dy } of leaves) {
    const dot = dots[at];
    const x = dot.x + dx * scale;
    const y = dot.y + dy * scale;
    const turn = dot.bent ? turned(angle, dot) : angle;
    const along = Math.cos(turn) * size * scale;
    const down = Math.sin(turn) * size * scale;
    context.moveTo(x, y);
    context.quadraticCurveTo(x + along * 0.4 - down * 0.5, y + down * 0.4 + along * 0.5, x + along, y + down);
    context.quadraticCurveTo(x + along * 0.4 + down * 0.5, y + down * 0.4 - along * 0.5, x, y);
  }
  context.fill();
}

/** How far a clump of this size reaches. */
export const reachOfClump = (size) => size * OUTER;

/** The mass of leaves far behind the branches, which stays still: soft clumps that flow into each other, and denser ones in their upper part. */
export function drawClumps(context, clumps, dots, scale) {
  for (const [part, shift] of [
    [1, 0],
    [0.62, 0.3],
  ]) {
    context.globalAlpha = CLUMPS;
    context.beginPath();
    for (const { at, size, turn } of clumps) {
      const [x, y] = [dots[at].x, dots[at].y - size * shift * scale];
      const r = size * part * scale;
      // An uneven edge with a few bumps, like leaves seen from afar.
      const edge = (k, away) => {
        const angle = turn + (k * Math.PI) / BUMPS;
        return [x + Math.cos(angle) * r * away, y + Math.sin(angle) * r * away];
      };
      context.moveTo(...edge(0, INNER));
      for (let k = 1; k < BUMPS * 2; k += 2)
        context.quadraticCurveTo(...edge(k, OUTER), ...edge(k + 1, INNER));
    }
    context.fill();
  }
}

/** Some leaves are behind the branches and some in front of them. Without `clumps` something else has drawn them already. */
export function drawTree(context, tree, dots, scale) {
  const [far, middle, near] = tree.leaves;
  context.lineCap = context.lineJoin = 'round';
  if (tree.clumps) drawClumps(context, tree.clumps, dots, scale);
  drawLeaves(context, far, dots, scale, 0.3);
  drawWood(context, tree, dots, scale);
  drawLeaves(context, middle, dots, scale, 0.42);
  drawLeaves(context, near, dots, scale, 0.62);
  context.globalAlpha = 1;
}
