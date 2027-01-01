// The net of lanes on which the lines of the timeline run, and what already stands on it: cards and other lines.
import { clamp } from '../lib/numbers.js';

const LANE = 18;
const APART = 9; // between lines of different couples
const BEND_ROOM = 24; // around a bend and a knot
const BESIDE_CARD = 9;
const TOUCH = 4; // a line this close would look like the edge of the card
export const BELOW_CARD = 24; // room for the lines to that person
const MOST_LANES = 100; // in one gap, so that a mistyped year, such as 0194, does not make the net huge
const MIXED = Infinity; // lines of several couples

/** Places in order, with more of them in the gaps, so that there is always a lane nearby. */
function lanesThrough(places) {
  const sorted = [...new Set(places)].sort((a, b) => a - b);
  const wide = [sorted[0] - 6 * LANE, ...sorted, sorted.at(-1) + 6 * LANE]; // room to go around everything
  return wide.flatMap((place, i) => {
    const gap = (wide[i + 1] ?? place) - place;
    const parts = clamp(Math.floor(gap / LANE), 1, MOST_LANES);
    return Array.from({ length: parts }, (_, part) => place + (gap * part) / parts);
  });
}

/** The number of the first lane at or after a place. */
export function laneFrom(lanes, place) {
  let [low, high] = [0, lanes.length - 1];
  while (low < high) {
    const half = (low + high) >> 1;
    if (lanes[half] < place - 0.01) low = half + 1;
    else high = half;
  }
  return low;
}

/** The lane closest to a place, among those between two others. Without any, the place itself. */
export function closestLane(lanes, place, low, high) {
  const inside = lanes.filter((lane) => lane >= low - 0.01 && lane <= high + 0.01);
  if (!inside.length) return place;
  return inside.reduce((best, lane) => (Math.abs(lane - place) < Math.abs(best - place) ? lane : best));
}

/** The straight pieces of a line. Axis 0 is horizontal, 1 is vertical, and `at` is the place on the other one. */
export const piecesOf = (points) =>
  points.slice(1).map((b, i) => {
    const a = points[i];
    const axis = Math.abs(a[1] - b[1]) < 0.5 ? 0 : 1;
    return { axis, at: a[1 - axis], from: Math.min(a[axis], b[axis]), to: Math.max(a[axis], b[axis]) };
  });

/**
 * `cards`: [{ left, right, top, bottom }], `xs` and `ys`: where else a lane is needed.
 * A `net` is a positive number of lines that may touch one another.
 */
export function laneNet(cards, xs, ys) {
  const lanes = [
    lanesThrough([...xs, ...cards.flatMap(({ left, right }) => [left, right])]),
    lanesThrough([...ys, ...cards.flatMap(({ top, bottom }) => [top, bottom])]),
  ];
  const [width, height] = lanes.map((list) => list.length);
  const steps = [1, width]; // from a cell to the next one along each axis
  // What is on the piece from a cell to the next one, separately for both axes.
  const [cardAt, netAt] = [Uint8Array, Float32Array].map((Kind) =>
    [0, 1].map(() => new Kind(width * height)),
  );

  /** Visits the pieces of an axis which are between two places, on the lanes between two others. */
  const visit = (axis, [from, to], [first, last], action) => {
    const [along, across] = [lanes[axis], lanes[1 - axis]];
    const start = Math.max(0, laneFrom(along, from + 0.02) - 1);
    for (let j = laneFrom(across, first); j < across.length && across[j] <= last + 0.01; j++)
      for (let i = start; i < along.length - 1 && along[i] < to - 0.01; i++)
        action(i * steps[axis] + j * steps[1 - axis]);
  };

  /** 1: near a card, 2: on a card. */
  const markCard = (axis, along, across, value) =>
    visit(axis, along, across, (cell) => (cardAt[axis][cell] = Math.max(cardAt[axis][cell], value)));
  for (const { left, right, top, bottom } of cards) {
    const beside = [left - BESIDE_CARD + 0.1, right + BESIDE_CARD - 0.1];
    markCard(0, beside, [top - BESIDE_CARD + 0.1, bottom + BELOW_CARD - 0.1], 1);
    markCard(1, [top, bottom], beside, 1);
    markCard(0, [left, right], [top - TOUCH, bottom + TOUCH], 2);
    markCard(1, [top, bottom], [left - TOUCH, right + TOUCH], 2);
  }

  /** `net` for a line that is here, `-net` for one that is only near. */
  const markLine = (axis, along, across, net, value) =>
    visit(axis, along, across, (cell) => {
      const now = netAt[axis][cell];
      if (!now || now === -net) netAt[axis][cell] = value;
      else if (now !== net) netAt[axis][cell] = now > 0 || value > 0 ? MIXED : -MIXED;
    });
  const around = (place, room) => [place - room + 0.1, place + room - 0.1];

  const isOnCard = (axis, cell) => cardAt[axis][cell] === 2;
  const isNearCard = (axis, cell) => cardAt[axis][cell] > 0;
  const isNearLine = (axis, cell, net) => netAt[axis][cell] !== 0 && Math.abs(netAt[axis][cell]) !== net;

  /** Other lines should not cross close to this point. */
  const leaveRoom = (point, net) => {
    for (const axis of [0, 1])
      markLine(axis, around(point[axis], BEND_ROOM), around(point[1 - axis], BEND_ROOM), net, -net);
  };

  return {
    lanes,
    steps,
    isOnCard,
    isNearCard,
    isNearLine,
    leaveRoom,

    /** Whether a line going along an axis meets another one in this cell. */
    isCrossing(axis, cell, net) {
      const across = 1 - axis;
      const isOther = (owner) => owner > 0 && owner !== net;
      return isOther(netAt[across][cell - steps[across]]) || isOther(netAt[across][cell]);
    },

    /** Whether a line has cards and other lines at a distance. */
    isFree: (points, net) =>
      piecesOf(points).every(({ axis, at, from, to }) => {
        const lane = lanes[1 - axis][laneFrom(lanes[1 - axis], at)];
        let isGood = true;
        visit(axis, [from, to], [lane, lane], (cell) => {
          if (isNearCard(axis, cell) || isNearLine(axis, cell, net)) isGood = false;
        });
        return isGood;
      }),

    /** Forgets all the drawn lines, but not the cards. */
    clear: () => netAt.forEach((cells) => cells.fill(0)),

    /** Remembers a drawn line, so that the next ones keep away from it. */
    keep(points, net) {
      for (const { axis, at, from, to } of piecesOf(points)) {
        if (to - from < 0.5) continue;
        markLine(axis, [from - APART, to + APART], around(at, APART), net, -net);
        markLine(axis, [from, to], around(at, 0.6), net, net);
      }
      points.slice(1, -1).forEach((bend) => leaveRoom(bend, net));
    },
  };
}
