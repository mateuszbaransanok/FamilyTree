// Charts of a given shape, such as a screen or a sheet of paper. A family much wider than high, or the other way round, gets
// more room between the cards in the direction it lacks. The cards themselves stay as they are.
import { NO_STRETCH } from './layout.js';

const CLOSE = 0.02; // in logarithms, in which the shape changes evenly

export const ratioOf = ({ x0, x1, y0, y1 }) => (x1 - x0) / (y1 - y0);

/**
 * The layout that comes the closest to the `ratio` of width to height. `layoutWith(stretch, isSketch)`: a sketch only has to have
 * the right bounds, `edgesOf`: what the whole chart takes, `most`: with even more room the people would get lost in it.
 */
export function layoutInShape(layoutWith, edgesOf, ratio, most) {
  const offOf = (stretch) => Math.log(ratioOf(edgesOf(layoutWith(stretch, true))) / ratio); // above 0 when it is too wide
  const start = offOf(NO_STRETCH);
  const [axis, sign] = start > 0 ? ['y', 1] : ['x', -1];
  let [low, high] = [0, Math.log(most)];
  let best = { stretch: NO_STRETCH, off: Math.abs(start) };
  while (high - low > CLOSE && best.off > CLOSE) {
    const size = (low + high) / 2;
    const stretch = { ...NO_STRETCH, [axis]: Math.exp(size) };
    const off = offOf(stretch) * sign;
    if (Math.abs(off) < best.off) best = { stretch, off: Math.abs(off) };
    if (off > 0) low = size;
    else high = size;
  }
  return layoutWith(best.stretch);
}
