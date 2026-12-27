// Where everyone stands from left to right. People keep their order, and move until as many children as possible stand
// straight above the line between their parents. Then the shorter the lines, the better.
const BEND = 60; // how much longer a line may get to become straight
const COUPLE_PULL = 0.4;
const CENTER_PULL = 0.3; // children towards the middle between their parents
const ROUNDS = 12;

const sum = (numbers) => numbers.reduce((total, x) => total + x, 0);
const middleOf = (places) => (Math.min(...places) + Math.max(...places)) / 2;
const clamp = (x, low, high) => Math.max(low, Math.min(high, x));

/** Where the line to the children starts: under the middle child, as far as the parents allow. */
export function knotOf(parents, kids, room) {
  const sorted = [...kids].sort((a, b) => a - b);
  const [low, high] = [Math.min(...parents), Math.max(...parents)];
  if (low === high) return low;
  const within = sorted.filter((x) => x >= low + room && x <= high - room);
  const middle = (sorted[0] + sorted.at(-1)) / 2;
  const best = within.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle;
  return low + room > high - room ? (low + high) / 2 : clamp(best, low + room, high - room);
}

/** `order`: people from left to right. `spaceOf(a, b)`: the distance they need, or 0. Returns person → x. */
export function placePeople({ order, couples, families, spaceOf, room }) {
  const right = new Map(order.map((id) => [id, []]));
  const left = new Map(order.map((id) => [id, []]));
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

  const x = new Map();
  for (const id of order) x.set(id, Math.max(0, ...left.get(id).map(([a, space]) => x.get(a) + space)));

  // ---- What each family costs ----
  const parts = [
    ...families.map(({ ids, kids }) => ({
      people: [...ids, ...kids.map(({ id }) => id)],
      cost: (at) => {
        const places = kids.map(({ id }) => at(id));
        const parents = ids.map(at);
        const knot = knotOf(parents, places, room);
        const aside = CENTER_PULL * Math.abs(knot - middleOf(parents));
        return (
          aside +
          sum(places.map((place) => Math.abs(place - knot) + (Math.abs(place - knot) > 0.5 ? BEND : 0)))
        );
      },
    })),
    ...couples.map(({ ids: [a, b] }) => ({
      people: [a, b],
      cost: (at) => COUPLE_PULL * Math.abs(at(a) - at(b)),
    })),
  ];
  const partsOf = new Map(order.map((id) => [id, []]));
  parts.forEach((part) => part.people.forEach((id) => partsOf.get(id).push(part)));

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
    const gain = sum([...touched].map(({ cost }) => cost((id) => x.get(id)) - cost(at)));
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

  for (let round = 0, isBetter = true; isBetter && round < ROUNDS; round++) {
    isBetter = false;
    families.forEach(({ ids, kids }, i) => {
      for (const { id } of kids) {
        const knot = knotOf(ids.map((parent) => x.get(parent)), kids.map((kid) => x.get(kid.id)), room); // prettier-ignore
        if (improve(parts[i], [id], ids, knot - x.get(id))) isBetter = true;
      }
      // The outer parent makes room for the child to stand straight above the line.
      if (ids.length < 2) return;
      const [a, b] = [...ids].sort((p, q) => x.get(p) - x.get(q));
      const all = kids.map(({ id }) => id);
      const parents = ids.map((id) => x.get(id));
      const aside = middleOf(parents) - knotOf(parents, all.map((id) => x.get(id)), room); // prettier-ignore
      for (const share of [1, 0.5, 0.25]) if (improve(parts[i], all, ids, aside * share)) isBetter = true;
      for (const { id } of kids) {
        const place = x.get(id);
        if (improve(parts[i], [a], [id], Math.min(0, place - room - x.get(a)))) isBetter = true;
        if (improve(parts[i], [b], [id], Math.max(0, place + room - x.get(b)))) isBetter = true;
      }
    });
    couples.forEach(({ ids }, i) => {
      const [a, b] = [...ids].sort((p, q) => x.get(p) - x.get(q));
      const spare = x.get(b) - x.get(a) - spaceOf(a, b);
      for (const share of [1, 0.5, 0.25])
        if (improve(parts[families.length + i], [a], [b], spare * share)) isBetter = true;
    });
  }
  return x;
}
