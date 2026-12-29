const STEPS = 12; // points of each bend

export const clamp = (x, least, most) => Math.min(most, Math.max(least, x));
export const mix = (a, b, t) => a + (b - a) * t;

/** A bent line through the places, which goes upwards through each of them, so that it has no corners there, unless it should `lean` towards the next one. `from` and `to`: half widths of its ends, the larger `taper`, the longer it stays like the first one. `straight`: how many bends at the beginning keep the first width, without waves. */
export function bough(places, from, to, random, { taper = 0.8, straight = 0, lean = 0 } = {}) {
  const line = [];
  const last = (places.length - 1 - straight) * STEPS;
  const phase = random() * 6;
  places.slice(1).forEach((b, i) => {
    const a = places[i];
    const rise = a.y - b.y;
    const first = { x: a.x + (b.x - a.x) * lean, y: a.y - rise * 0.42 };
    const second = { x: b.x - (b.x - a.x) * lean * 0.8, y: b.y + rise * 0.36 };
    for (let k = i ? 1 : 0; k <= STEPS; k++) {
      const [t, u] = [k / STEPS, 1 - k / STEPS];
      const at = (axis) =>
        u ** 3 * a[axis] + 3 * u * u * t * first[axis] + 3 * u * t * t * second[axis] + t ** 3 * b[axis];
      const done = Math.max(0, (i - straight) * STEPS + k) / last;
      const wave = Math.sin(done * 9 + phase) * 6 * Math.sin(done * Math.PI);
      line.push({ x: at('x') + wave, y: at('y'), half: mix(from, to, done ** taper) });
    }
  });
  return line;
}

/** The same line with a narrower beginning, up to half of the width `first`, or with a narrower end, up to `last`. Each takes one bend. */
export function narrowed(line, { first = Infinity, last = Infinity }) {
  const part = (k) => Math.min(1, k / STEPS);
  return line.map((point, k) => {
    const start = mix(Math.min(first, point.half), point.half, part(k));
    return { ...point, half: mix(Math.min(last, start), start, part(line.length - 1 - k)) };
  });
}

/** A curve through the middles between the points, so that there are no corners. */
function curve(line) {
  const at = ({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const bends = line.slice(1, -1).map((a, i) => {
    const b = line[i + 2];
    return `Q${at(a)} ${at({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })}`;
  });
  return `${at(line[0])}${bends.join('')}L${at(line.at(-1))}`;
}

export const middleOf = (line) => `M${curve(line)}`;

/** The outline of a bough with its whole width. */
export function outlineOf(line) {
  const edge = (side) =>
    line.map(({ x, y, half }, k) => {
      const [a, b] = [line[Math.max(0, k - 1)], line[Math.min(line.length - 1, k + 1)]];
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return { x: x + ((a.y - b.y) / length) * half * side, y: y + ((b.x - a.x) / length) * half * side };
    });
  return `M${curve(edge(-1))}L${curve(edge(1).reverse())}Z`;
}
