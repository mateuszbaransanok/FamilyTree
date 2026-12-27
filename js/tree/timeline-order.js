// Who stands to the left of whom on the timeline. Children go between their parents, and the relatives of each parent
// on the outer side of that parent, so the lines of different families have no reason to cross.
const noOne = () => ({ left: [], right: [] });

/** One list of people, from left to right, for each family with no ties to the others. */
export function orderPeople(ix, home) {
  const taken = new Set();
  const free = (ids) => ids.filter((id) => !taken.has(id));
  const take = (ids) => ids.forEach((id) => taken.add(id));
  const hasFreeParents = (id) => free(ix.parents(id)).length > 0;
  const bringsFamily = (id) => free(ix.partners(id)).some(hasFreeParents);

  /** A person with partners and descendants. Partners whose parents are still to be placed are added to `waiting`. */
  const branch = (id, side, waiting) => {
    if (taken.has(id)) return [];
    const mates = free(ix.partners(id));
    take([id, ...mates]);
    waiting[side].push(...mates.filter(hasFreeParents));
    const kidsWith = (mate) => ix.children(id).filter((kid) => ix.otherParent(id, kid) === mate);
    const half = (offset, isLeft) =>
      mates
        .filter((_, i) => i % 2 === offset)
        .map((mate) => {
          const shared = row(kidsWith(mate), waiting, isLeft ? 'left' : 'right');
          const others = row(ix.children(mate), waiting, isLeft ? 'left' : 'right');
          return isLeft ? [...others, mate, ...shared] : [...shared, mate, ...others];
        });
    const isLeft = side === 'left';
    const left = half(isLeft ? 0 : 1, true).reverse();
    const right = half(isLeft ? 1 : 0, false);
    return [...left.flat(), id, ...row(ix.children(id), waiting, side), ...right.flat()];
  };

  /** Siblings by age. Those who bring in another family go to the edges, closest to it. */
  const row = (ids, waiting, side = null) => {
    const kids = free(ids);
    const [right, left] = [0, 1].map((edge) => kids.filter(bringsFamily).filter((_, i) => i % 2 === edge));
    const isOnEdge = new Set([...left, ...right]);
    const outer = side === 'left' ? [...right, ...left] : left;
    const inner = side === 'left' ? [] : right;
    const middle = kids.filter((id) => !isOnEdge.has(id));
    return [
      ...outer.flatMap((id) => branch(id, 'left', waiting)),
      ...middle.flatMap((id) => branch(id, 'right', waiting)),
      ...inner.flatMap((id) => branch(id, 'right', waiting)),
    ];
  };

  /** Puts the parents of a person around `people`, with their other children and their own ancestors. */
  const around = (id, people, side, waiting = noOne()) => {
    const [first, ...rest] = free(ix.parents(id));
    let list = people;
    if (first) {
      const second = rest.find((x) => ix.partners(first).includes(x));
      const pair = second ? [first, second] : [first];
      take(pair);
      const siblings = free(ix.children(first)).filter((x) => !second || ix.parents(x).includes(second));
      const all = ix.children(first);
      const isOlder = (x) => side === 'left' || (!side && all.indexOf(x) < all.indexOf(id));
      const older = row(siblings.filter(isOlder), waiting, 'left');
      const younger = row(siblings, waiting, 'right');
      list = [...older, ...people, ...younger];
      pair.forEach((parent, i) => {
        const outside = i ? 'right' : 'left';
        const beyond = noOne();
        const others = free(ix.partners(parent)).flatMap((mate) => {
          const group = branch(mate, outside, beyond);
          if (hasFreeParents(mate)) beyond[outside].push(mate);
          return group;
        });
        const halfSiblings = row(ix.children(parent), beyond, outside);
        const own = i ? [parent, ...halfSiblings, ...others] : [...others, ...halfSiblings, parent];
        const wing = around(parent, own, outside, beyond);
        list = i ? [...list, ...wing] : [...wing, ...list];
      });
    }
    for (const mate of waiting.left) list = [...around(mate, [], 'left'), ...list];
    for (const mate of waiting.right) list = [...list, ...around(mate, [], 'right')];
    return list;
  };

  const family = (start) => {
    const waiting = noOne();
    const side = bringsFamily(start) ? 'left' : null;
    const list = around(start, branch(start, 'right', waiting), side, waiting);
    for (let i = 0; i < list.length; i++) {
      const missing = [...ix.parents(list[i]), ...ix.partners(list[i]), ...ix.children(list[i])];
      for (const id of missing) {
        if (taken.has(id)) continue;
        const more = noOne();
        list.splice(i + 1, 0, ...around(id, branch(id, 'right', more), 'right', more));
      }
    }
    return list;
  };

  return [home, ...ix.byId.keys()].flatMap((id) => (ix.byId.has(id) && !taken.has(id) ? [family(id)] : []));
}
