// Pictures of a given shape, such as a sheet of paper or a screen. A family much wider than high, or the other way round, gets more room between
// the cards in the direction it lacks. The cards themselves stay as they are.
import { NO_STRETCH } from '../tree/layout.js';

/** With even more room the people would get lost in it. The rest of the picture stays empty. */
const MOST = 6;
const ROUNDS = 5;
const CLOSE = 0.01;

const ratioOf = ({ x0, x1, y0, y1 }) => (x1 - x0) / (y1 - y0);

/** The layout from `layoutWith(stretch)` that comes the closest to the `ratio` of width to height. `edgesOf`: what the picture takes. */
export function layoutInShape(layoutWith, edgesOf, ratio) {
  const first = layoutWith(NO_STRETCH);
  const offOf = (layout) => Math.log(ratioOf(edgesOf(layout)) / ratio); // above 0 when it is too wide
  const start = offOf(first);
  const [axis, sign] = start > 0 ? ['y', 1] : ['x', -1];
  let [best, before] = [first, { size: 0, off: start * sign }];
  let size = before.off; // logarithms, in which the shape changes evenly
  for (let round = 0; round < ROUNDS && before.off > CLOSE; round++) {
    size = Math.min(Math.log(MOST), Math.max(0, size));
    const layout = layoutWith({ ...NO_STRETCH, [axis]: Math.exp(size) });
    const off = offOf(layout) * sign;
    if (Math.abs(off) < Math.abs(offOf(best))) best = layout;
    const slope = (before.off - off) / (size - before.size);
    if (Math.abs(off) < CLOSE || !(slope > 0)) break;
    before = { size, off: Math.abs(off) };
    size += off / slope;
    if (size === before.size) break;
  }
  return best;
}

/** The same edges with room added on both sides, so that the shape is exact. */
export function padded({ x0, x1, y0, y1 }, ratio) {
  const [width, height] = [x1 - x0, y1 - y0];
  const across = Math.max(0, height * ratio - width) / 2;
  const down = Math.max(0, width / ratio - height) / 2;
  return { x0: x0 - across, x1: x1 + across, y0: y0 - down, y1: y1 + down };
}
