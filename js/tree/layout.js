// The size of the cards and the places on them.
/** The width of a person on a card. */
export const TILE = 128;
export const PAD = 12;
/** Enough for a first name and a surname of two lines each, and the years. */
export const H = 186;
export const FACE = 54; // height of the middle of the photo
/** How many times larger the room between the cards is, across and upwards. The cards stay as they are. */
export const NO_STRETCH = { x: 1, y: 1 };
/** Between two cards that stand side by side. */
export const GAP = 32;

export const hasPerson = (id) => (node) => node.rows.some((row) => row.id === id);

/** The middle of a person on a card, which may also have their partners. */
export const personX = ({ x, rows }, person) =>
  x + (rows.findIndex(({ id }) => id === person) + 0.5 - rows.length / 2) * TILE;

export function boundsOf(nodes) {
  return {
    x0: Math.min(...nodes.map((n) => n.x - n.cw / 2)),
    x1: Math.max(...nodes.map((n) => n.x + n.cw / 2)),
    y0: Math.min(...nodes.map((n) => n.y)),
    y1: Math.max(...nodes.map((n) => n.y + n.h)),
  };
}
