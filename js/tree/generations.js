// Which generation everyone belongs to, and choosing some of them.
const YEARS_PER_GENERATION = 28;

/** One family, counted from a person: a parent is one less, a child one more. Marriages count last, as they may join different generations. */
function countFrom(ix, start) {
  const numbers = new Map();
  const blood = [[start, 0]];
  const beside = [];
  while (blood.length || beside.length) {
    const [id, number] = blood.shift() || beside.shift();
    if (numbers.has(id)) continue;
    numbers.set(id, number);
    ix.parents(id).forEach((parent) => blood.push([parent, number - 1]));
    ix.children(id).forEach((child) => blood.push([child, number + 1]));
    ix.mates(id).forEach((partner) => beside.push([partner, number]));
  }
  return numbers;
}

/** Person → number, the higher the younger. Families with no ties are matched by years of birth. */
export function generations(ix, years, home) {
  const numbers = new Map();
  for (const start of [home, ...ix.byId.keys()]) {
    if (!ix.byId.has(start) || numbers.has(start)) continue;
    const family = [...countFrom(ix, start)];
    const drift = family.map(([id, number]) => years.get(id) / YEARS_PER_GENERATION - number);
    const shift = Math.round(drift.reduce((sum, x) => sum + x, 0) / drift.length);
    family.forEach(([id, number]) => numbers.set(id, number + shift));
  }
  return numbers;
}

/** The same family index, limited to some people. */
export function onlyPeople(ix, isShown) {
  const limited = (list) => (id) => list(id).filter(isShown);
  return {
    ...ix,
    byId: new Map([...ix.byId].filter(([id]) => isShown(id))),
    parents: limited(ix.parents),
    partners: limited(ix.partners),
    mates: limited(ix.mates),
    children: limited(ix.children),
    siblings: limited(ix.siblings),
  };
}

// ---- Choosing generations. A range is { from, to }, `levels` are all the numbers of generations in order ----
export const ALL = { from: -Infinity, to: Infinity };
export const isWithin = ({ from, to }, level) => level >= from && level <= to;

/** A range on the scale of the `levels` to choose from, of `everyone` in the family (person → number): which of them is the first and the last one shown, and their `numbers`, where 1 is the oldest generation of the whole family, also when it is hidden or outside the scope. */
export function rangeOnScale(levels, everyone, range) {
  const oldest = Math.min(...everyone.values());
  const shown = levels.filter((level) => isWithin(range, level));
  const [first, last] = shown.length ? [shown[0], shown.at(-1)] : [levels[0], levels.at(-1)]; // see peopleIn()
  return {
    levels,
    numbers: levels.map((level) => level - oldest + 1),
    total: Math.max(...everyone.values()) - oldest + 1,
    from: levels.indexOf(first),
    to: levels.indexOf(last),
  };
}

/** The other way round. An end of the scale stays open, so that a generation added there later shows too. */
export const rangeOf = (levels, from, to) => ({
  from: from > 0 ? levels[from] : -Infinity,
  to: to < levels.length - 1 ? levels[to] : Infinity,
});
