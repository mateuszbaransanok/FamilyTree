// Where everyone stands from left to right. People keep their order, and move until as many children as possible stand
// straight above the line between their parents. Then the shorter the lines, the better.
const BEND = 60; // how much longer a line may get to become straight
const COUPLE_PULL = 0.4;
const ROUNDS = 12;
const SHARES = [1, 0.5, 0.25]; // when there is no room for the whole move, a part of it may do
export const SNAP = 24; // a line this close to straight becomes straight

const sum = (numbers) => numbers.reduce((total, x) => total + x, 0);
/** The line to the children starts in the middle between the parents. */
export const middleOf = (places) => (Math.min(...places) + Math.max(...places)) / 2;

/** Who keeps a distance from whom: two maps, person → [[neighbour, distance]], to the left and to the right. */
function neighbours(order, spaceOf) {
  const [left, right] = [0, 1].map(() => new Map(order.map((id) => [id, []])));
  order.forEach((a, i) => {
    const kept = [];
    for (const b of order.slice(i + 1)) {
      const space = spaceOf(a, b);
      // When someone between them already keeps the distance, there is nothing to add.
      if (!space || kept.some((x) => spaceOf(x, b))) continue;
      kept.push(b);
      right.get(a).push([b, space]);
      left.get(b).push([a, space]);
    }
  });
  return { left, right };
}

// ---- The length of lines, longer when they bend. `at`: person → x ----
const familyPart = ({ ids, kids }) => ({
  people: [...ids, ...kids.map(({ id }) => id)],
  cost: (at) => {
    const knot = middleOf(ids.map(at));
    return sum(kids.map(({ id }) => Math.abs(at(id) - knot)).map((away) => away + (away > 0.5 ? BEND : 0)));
  },
});
const couplePart = ({ ids: [a, b] }) => ({
  people: [a, b],
  cost: (at) => COUPLE_PULL * Math.abs(at(a) - at(b)),
});

/** `order`: people from left to right. `spaceOf(a, b)`: the distance they need, or 0. Returns person → x. */
export function placePeople({ order, couples, families, spaceOf }) {
  const { left, right } = neighbours(order, spaceOf);
  const x = new Map();
  for (const id of order) x.set(id, Math.max(0, ...left.get(id).map(([a, space]) => x.get(a) + space)));
  const placeOf = (id) => x.get(id);

  const [familyParts, coupleParts] = [families.map(familyPart), couples.map(couplePart)];
  const partsOf = new Map(order.map((id) => [id, []]));
  for (const part of [...familyParts, ...coupleParts])
    part.people.forEach((id) => partsOf.get(id).push(part));

  /** Moves people by `shift` and pushes the others out of the way, if that makes the lines better. */
  const tryMove = (ids, shift) => {
    const moved = new Map(ids.map((id) => [id, x.get(id) + shift]));
    const at = (id) => moved.get(id) ?? x.get(id);
    const [ahead, sign] = shift > 0 ? [right, 1] : [left, -1];
    for (const id of moved.keys()) {
      for (const [other, space] of ahead.get(id)) {
        const least = at(id) + sign * space;
        if (sign * (least - at(other)) > 0.01) {
          moved.delete(other); // to be visited again
          moved.set(other, least);
        }
      }
    }
    const touched = new Set([...moved.keys()].flatMap((id) => partsOf.get(id)));
    const gain = sum([...touched].map(({ cost }) => cost(placeOf) - cost(at)));
    if (gain < 0.5) return false;
    moved.forEach((place, id) => x.set(id, place));
    return true;
  };

  /** Everyone tied to these people other than through `without`. */
  const sideOf = (ids, without) => {
    const found = new Set(ids);
    for (const id of found)
      for (const part of partsOf.get(id))
        if (part !== without) part.people.forEach((other) => found.add(other));
    return [...found];
  };
  const improve = (part, ids, others, shift) => {
    if (Math.abs(shift) < 0.5) return false;
    const [near, far] = [sideOf(ids, part), sideOf(others, part)];
    const isApart = !near.some((id) => others.includes(id));
    return (
      tryMove(ids, shift) ||
      tryMove(others, -shift) ||
      (isApart && (tryMove(near, shift) || tryMove(far, -shift)))
    );
  };

  /** Tries to straighten the lines of one family. Returns whether anything got better. */
  const straighten = ({ ids, kids }, part) => {
    let isBetter = false;
    const move = (...how) => {
      if (improve(part, ...how)) isBetter = true;
    };
    const knot = () => middleOf(ids.map(placeOf));
    for (const { id } of kids) move([id], ids, knot() - x.get(id));
    if (ids.length < 2) return isBetter;
    const [a, b] = [...ids].sort((p, q) => x.get(p) - x.get(q));
    const all = kids.map(({ id }) => id);
    const aside = knot() - middleOf(all.map(placeOf));
    for (const share of SHARES) move(all, ids, aside * share);
    // One parent moves away until the middle is under the child.
    for (const { id } of kids) {
      const place = x.get(id);
      move([a], [id], Math.min(0, 2 * (place - knot())));
      move([b], [id], Math.max(0, 2 * (place - knot())));
    }
    return isBetter;
  };

  /** Brings two partners closer to each other. */
  const bringCloser = ({ ids }, part) => {
    const [a, b] = [...ids].sort((p, q) => x.get(p) - x.get(q));
    const spare = x.get(b) - x.get(a) - spaceOf(a, b);
    return SHARES.map((share) => improve(part, [a], [b], spare * share)).some(Boolean);
  };

  for (let round = 0; round < ROUNDS; round++) {
    const better = [
      ...families.map((family, i) => straighten(family, familyParts[i])),
      ...couples.map((couple, i) => bringCloser(couple, coupleParts[i])),
    ];
    if (!better.some(Boolean)) break;
  }
  return x;
}
