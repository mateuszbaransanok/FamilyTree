// Where everyone stands from left to right. People keep their order, and move until as many children as possible stand
// straight above the line between their parents. Then the shorter the lines, the better.
const BEND = 60; // how much longer a line may get to become straight
// How much a pixel between partners costs, against 1 for a pixel of a line to a child. First the lines get straight. Then partners who are
// still far apart come together, even when the lines to their own parents get longer by as much.
const COUPLE_PULLS = [0.4, 1.2];
const ROUNDS = 12;
const SHARES = [1, 0.5, 0.25]; // when there is no room for the whole move, a part of it may do
export const SNAP = 24; // a line this close to straight becomes straight

/** The line to the children starts in the middle between the parents. */
export const middleOf = (places) => (Math.min(...places) + Math.max(...places)) / 2;

/** Who keeps a distance from whom: two lists, person → [[neighbour, distance]], to the left and to the right. */
function neighbours(order, spaceOf) {
  const [left, right] = [0, 1].map(() => order.map(() => []));
  order.forEach((a, i) => {
    const kept = [];
    for (let j = i + 1; j < order.length; j++) {
      const space = spaceOf(a, order[j]);
      // When someone between them already keeps the distance, there is nothing to add.
      if (!space || kept.some((x) => spaceOf(x, order[j]))) continue;
      kept.push(order[j]);
      right[i].push([j, space]);
      left[j].push([i, space]);
    }
  });
  return { left, right };
}

// ---- The length of lines, longer when they bend. `at`: the place of each person ----
const familyPart = ({ ids, kids }) => ({
  people: [...ids, ...kids],
  cost(at) {
    let [low, high] = [Infinity, -Infinity];
    for (const id of ids) {
      low = Math.min(low, at[id]);
      high = Math.max(high, at[id]);
    }
    const knot = (low + high) / 2;
    let total = 0;
    for (const id of kids) {
      const away = Math.abs(at[id] - knot);
      total += away + (away > 0.5 ? BEND : 0);
    }
    return total;
  },
});
const couplePart = ({ ids: [a, b] }, pull) => ({
  people: [a, b],
  cost: (at) => pull * Math.abs(at[a] - at[b]),
});

/**
 * `order`: people from left to right. `spaceOf(a, b)`: the distance they need, or 0. Returns person → x.
 * Inside, a person is their number in `order`, because this runs a great many times and plain lists are much faster.
 */
export function placePeople({ order, couples: mates, families: homes, spaceOf }) {
  const numberOf = new Map(order.map((id, i) => [id, i]));
  const numbersOf = (ids) => ids.map((id) => numberOf.get(id));
  const couples = mates.map(({ ids }) => ({ ids: numbersOf(ids) }));
  const families = homes.map(({ ids, kids }) => ({
    ids: numbersOf(ids),
    kids: numbersOf(kids.map(({ id }) => id)),
  }));
  const { left, right } = neighbours(order, spaceOf);
  const x = new Float64Array(order.length);
  order.forEach((_, i) => (x[i] = Math.max(0, ...left[i].map(([a, space]) => x[a] + space))));
  const middleAt = (ids) => middleOf(ids.map((id) => x[id]));

  const familyParts = families.map(familyPart);
  let coupleParts = [];
  let partsOf = [];
  const pullWith = (pull) => {
    coupleParts = couples.map((couple) => couplePart(couple, pull));
    partsOf = order.map(() => []);
    for (const part of [...familyParts, ...coupleParts]) {
      part.now = part.cost(x);
      part.people.forEach((id) => partsOf[id].push(part));
    }
  };

  const next = Float64Array.from(x); // the places being tried
  const isListed = new Uint8Array(order.length); // who is on the list being made
  /** Moves people by `shift` and pushes the others out of the way, if that makes the lines better. */
  const tryMove = (ids, shift) => {
    const moved = [...ids];
    for (const id of moved) {
      next[id] = x[id] + shift;
      isListed[id] = 1;
    }
    const [ahead, sign] = shift > 0 ? [right, 1] : [left, -1];
    // The list grows on the way. Someone pushed further after their turn gets another one.
    for (let i = 0; i < moved.length; i++) {
      const id = moved[i];
      isListed[id] = 0;
      for (const [other, space] of ahead[id]) {
        const least = next[id] + sign * space;
        if (sign * (least - next[other]) <= 0.01) continue;
        next[other] = least;
        if (!isListed[other]) moved.push(other);
        isListed[other] = 1;
      }
    }
    const touched = [];
    let gain = 0;
    for (const id of moved)
      for (const part of partsOf[id]) {
        if (part.isTouched) continue;
        part.isTouched = true;
        touched.push(part);
        gain += part.now - part.cost(next);
      }
    const isBetter = gain >= 0.5;
    const [from, to] = isBetter ? [next, x] : [x, next];
    for (const id of moved) to[id] = from[id];
    for (const part of touched) {
      part.isTouched = false;
      if (isBetter) part.now = part.cost(x);
    }
    return isBetter;
  };

  /** Everyone tied to these people other than through `without`. */
  const sideOf = (ids, without) => {
    const found = [...ids];
    for (const id of found) isListed[id] = 1;
    for (const id of found)
      for (const part of partsOf[id]) {
        if (part === without) continue;
        for (const other of part.people) {
          if (!isListed[other]) found.push(other);
          isListed[other] = 1;
        }
      }
    for (const id of found) isListed[id] = 0;
    return found;
  };
  const improve = (part, ids, others, shift) => {
    if (Math.abs(shift) < 0.5) return false;
    if (tryMove(ids, shift) || tryMove(others, -shift)) return true;
    const near = sideOf(ids, part);
    if (others.some((id) => near.includes(id))) return false;
    return tryMove(near, shift) || tryMove(sideOf(others, part), -shift);
  };

  /** Tries to straighten the lines of one family. Returns whether anything got better. */
  const straighten = ({ ids, kids }, part) => {
    let isBetter = false;
    const move = (...how) => {
      if (improve(part, ...how)) isBetter = true;
    };
    for (const id of kids) move([id], ids, middleAt(ids) - x[id]);
    if (ids.length < 2) return isBetter;
    const [a, b] = [...ids].sort((p, q) => x[p] - x[q]);
    const aside = middleAt(ids) - middleAt(kids);
    for (const share of SHARES) move(kids, ids, aside * share);
    // One parent moves away until the middle is under the child.
    for (const id of kids) {
      const place = x[id];
      move([a], [id], Math.min(0, 2 * (place - middleAt(ids))));
      move([b], [id], Math.max(0, 2 * (place - middleAt(ids))));
    }
    return isBetter;
  };

  /** Brings two partners closer to each other. */
  const bringCloser = ({ ids }, part) => {
    const [a, b] = [...ids].sort((p, q) => x[p] - x[q]);
    const spare = x[b] - x[a] - spaceOf(order[a], order[b]);
    return SHARES.map((share) => improve(part, [a], [b], spare * share)).some(Boolean);
  };

  for (const pull of COUPLE_PULLS) {
    pullWith(pull);
    for (let round = 0; round < ROUNDS; round++) {
      const better = [
        ...families.map((family, i) => straighten(family, familyParts[i])),
        ...couples.map((couple, i) => bringCloser(couple, coupleParts[i])),
      ];
      if (!better.some(Boolean)) break;
    }
  }
  return new Map(order.map((id, i) => [id, x[i]]));
}
