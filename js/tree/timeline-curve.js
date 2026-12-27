// The line between two partners: a soft curve between the middles of their cards.
const DOT = 8; // from one dot to the next, as in css/tree.css
const STEPS = 24;

const at = ([p0, p1, p2, p3], t) => {
  const s = 1 - t;
  return p0 * s ** 3 + 3 * p1 * s * s * t + 3 * p2 * s * t * t + p3 * t ** 3;
};

/** Between two points on the sides of the cards, `start` to the left of `end`. */
export function curve(start, end) {
  const middle = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
  const xs = [start[0], middle[0], middle[0], end[0]];
  const ys = [start[1], start[1], end[1], end[1]];

  const yAt = (x) => {
    let [low, high] = [0, 1];
    for (let i = 0; i < STEPS; i++) {
      const t = (low + high) / 2;
      if (at(xs, t) < x) low = t;
      else high = t;
    }
    return at(ys, low);
  };

  // Drawn from the middle to both sides, so that the dots are the same distance from both cards.
  const half = ([x, y]) => {
    const near = [(3 * middle[0] + x) / 4, (middle[1] + y) / 2];
    return `M${middle.join(' ')}C${near.join(' ')} ${(middle[0] + x) / 2} ${y} ${x} ${y}`;
  };
  let length = 0;
  for (let i = 1; i <= STEPS; i++) {
    const [a, b] = [(i - 1) / STEPS, i / STEPS];
    length += Math.hypot(at(xs, b) - at(xs, a), at(ys, b) - at(ys, a));
  }
  const dots = Math.max(1, Math.round(length / 2 / DOT - 0.5));
  return {
    /** The corners the curve cuts. */
    points: [start, [middle[0], start[1]], [middle[0], end[1]], end],
    d: half(start) + half(end),
    /** For the `pathLength` attribute: whole dots, and half a space at each card. */
    length: 2 * DOT * (dots + 0.5),
    yAt,
  };
}
