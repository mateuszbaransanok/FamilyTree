// How large the cards are against the room between them and the tree behind them. The cards always have the same proportions.
import { NO_STRETCH, PAD, TILE } from './layout.js';
import { VIEWS } from './views.js';

/** With smaller cards no one could tell who is who, and the largest ones have just enough room for the lines. */
export const SIZES = [0.5, 1.25];
const [, LARGEST] = SIZES;

const CARD = TILE + 2 * PAD;
/** How far apart the cards can move for the shape of the chart, times the least room. */
export const MOST_ROOM = { chart: 3, picture: 6 };

/** The options of a layout. From the largest cards down, both the `gap` and the rows grow with the same step. `stretch`: more room for the shape. `spare`: how much of the usual room beside the people stays, none with the largest cards. */
export function layoutOptions(size, mode, stretch = NO_STRETCH) {
  const { leastGap, leastRoom } = VIEWS[mode];
  const room = LARGEST / size;
  const wider = Math.max(1, 1 / size); // the whole row, because cards far apart would lose their order around the parents
  return {
    gap: ((CARD + leastGap) * room) / wider - CARD,
    stretch: { x: stretch.x * wider, y: stretch.y * room * leastRoom },
    spare: Math.min(1, (LARGEST - size) / (LARGEST - 1)),
  };
}
