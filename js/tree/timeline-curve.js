// The shapes of the lines on the timeline: a soft curve between two partners, and rounded corners for all the rest.
const DASH = 14; // from one dash to the next, as in css/tree.css
const STEPS = 24;
const HALVINGS = 50; // enough for an exact place on the curve

const at = ([p0, p1, p2, p3], t) => {
  const s = 1 - t;
  return p0 * s ** 3 + 3 * p1 * s * s * t + 3 * p2 * s * t * t + p3 * t ** 3;
};

/** Between two points on the sides of the cards, `start` to the left of `end`. */
export function curve(start, end) {
  const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
  const xs = [start[0], middle[0], middle[0], end[0]];
  const ys = [start[1], start[1], end[1], end[1]];

  // Drawn from the middle to both sides, so that the dashes are the same distance from both cards.
  const half = ([x, y]) => {
    const near = [(3 * middle[0] + x) / 4, (middle[1] + y) / 2];
    return `M${middle.join(' ')}C${near.join(' ')} ${(middle[0] + x) / 2} ${y} ${x} ${y}`;
  };
  let length = 0;
  for (let i = 1; i <= STEPS; i++) {
    const [a, b] = [(i - 1) / STEPS, i / STEPS];
    length += Math.hypot(at(xs, b) - at(xs, a), at(ys, b) - at(ys, a));
  }
  const dashes = Math.max(1, Math.round(length / 2 / DASH - 0.5));
  return {
    /** The corners the curve cuts. */
    points: [start, [middle[0], start[1]], [middle[0], end[1]], end],
    d: half(start) + half(end),
    /** For the `pathLength` attribute: whole dashes, and half a space at each card. */
    length: 2 * DASH * (dashes + 0.5),
    middle: { x: middle[0], y: middle[1] },
    /** The height of the curve at a place between the cards. */
    heightAt(x) {
      let [low, high] = [0, 1];
      for (let i = 0; i < HALVINGS; i++) {
        const t = (low + high) / 2;
        if (at(xs, t) < x) low = t;
        else high = t;
      }
      return at(ys, low);
    },
  };
}

/** An SVG path through the points, with rounded corners. */
export function roundedPath(points, radius = 22) {
  const isSame = (a, b) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
  const isStraight = (a, b, c) =>
    [0, 1].some((axis) => Math.abs(a[axis] - b[axis]) < 0.5 && Math.abs(b[axis] - c[axis]) < 0.5);
  const way = [];
  for (const point of points) {
    if (way.length && isSame(way.at(-1), point)) continue;
    if (way.length > 1 && isStraight(way.at(-2), way.at(-1), point)) way.pop();
    way.push(point);
  }
  const lengthOf = (i) => Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]);
  // Two corners share the piece between them, the first and the last piece have only one.
  const spareOf = (i) => (i === 0 || i === way.length - 2 ? lengthOf(i) : lengthOf(i) / 2);
  const towards = (a, b, share) => `${a[0] + (b[0] - a[0]) * share} ${a[1] + (b[1] - a[1]) * share}`;
  const corners = way.slice(1, -1).map((point, i) => {
    const size = Math.min(radius, spareOf(i), spareOf(i + 1));
    return `L${towards(point, way[i], size / lengthOf(i))}Q${point.join(' ')} ${towards(point, way[i + 2], size / lengthOf(i + 1))}`;
  });
  return `M${way[0].join(' ')}${corners.join('')}L${way.at(-1).join(' ')}`;
}
