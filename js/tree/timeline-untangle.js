// The second look at the lines of the timeline. Two families may have to cross once, but hardly ever more, so those that do search for
// a better way, now that all the others are known. To try it with every crossing would take more than twice as long.
import { piecesOf } from './timeline-lanes.js';

const isInside = (place, { from, to }) => place > from + 0.5 && place < to - 0.5;
const isCrossing = (a, b) => a.axis !== b.axis && isInside(a.at, b) && isInside(b.at, a);

/** The pieces of several lines, each only once, because brothers and sisters share a part of the way. */
function piecesIn(lines) {
  const pieces = new Map();
  for (const piece of lines.flatMap(piecesOf)) pieces.set(Object.values(piece).join(' '), piece);
  return [...pieces.values()];
}
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
const countOf = (pieces, others) => sum(pieces.map((a) => others.filter((b) => isCrossing(a, b)).length));

/**
 * `births`: [{ number, lines }], the lines of each family, replaced here by better ones. `couples`: [{ number, points }].
 * `findAgain(i)`: other lines for a family, when `routes` know those of everyone else.
 */
export function untangle(births, couples, findAgain, routes) {
  const pieces = births.map(({ lines }) => piecesIn(lines));
  const between = couples.map(({ number, points }) => ({ number, pieces: piecesIn([points]) }));
  births.forEach((birth, i) => {
    const others = [
      ...pieces.filter((_, j) => j !== i),
      ...between.filter(({ number }) => number !== birth.number).map((couple) => couple.pieces),
    ];
    const crossingsOf = (own) => others.map((other) => countOf(own, other));
    const crossings = crossingsOf(pieces[i]);
    if (!crossings.some((count) => count > 1)) return;
    routes.clear();
    for (const { number, points } of couples) routes.keep(points, number);
    births.forEach(({ number, lines }, j) => {
      if (j !== i) lines.forEach((points) => routes.keep(points, number));
    });
    const again = findAgain(i);
    const newPieces = piecesIn(again.lines);
    if (sum(crossingsOf(newPieces)) >= sum(crossings)) return;
    births[i] = again;
    pieces[i] = newPieces;
  });
}
