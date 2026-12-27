// Which people the timeline shows when some generations or other lines are hidden.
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
    ix.partners(id).forEach((partner) => beside.push([partner, number]));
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

/** Ancestors and descendants of a person, with the partners of the person and of the descendants. */
function lineOf(ix, id) {
  const younger = [id, ...ix.descendants(id)];
  return [...ix.ancestors(id), ...younger, ...younger.flatMap((x) => ix.partners(x))];
}

export const linesOf = (ix, ids) => new Set(ids.flatMap((id) => lineOf(ix, id)));

/** The same family index, limited to some people. */
export function onlyPeople(ix, isShown) {
  const limited = (list) => (id) => list(id).filter(isShown);
  return {
    ...ix,
    byId: new Map([...ix.byId].filter(([id]) => isShown(id))),
    parents: limited(ix.parents),
    partners: limited(ix.partners),
    children: limited(ix.children),
    siblings: limited(ix.siblings),
  };
}

// ---- Hiding generations. A range is { from, to }, `levels` are all the numbers of generations in order ----
export const ALL = { from: -Infinity, to: Infinity };
export const isWithin = ({ from, to }, level) => level >= from && level <= to;

const distanceTo = (centers) => (level) => Math.min(...centers.map((center) => Math.abs(center - level)));

/** Without the generation furthest from the `centers`: the oldest, the youngest, or both. Null when nothing is left to hide. */
export function narrower(levels, range, centers) {
  const shown = levels.filter((level) => isWithin(range, level));
  const distance = distanceTo(centers);
  const [oldest, youngest] = [distance(shown[0]), distance(shown.at(-1))];
  const most = Math.max(oldest, youngest);
  const from = oldest === most ? shown[1] : range.from;
  const to = youngest === most ? shown.at(-2) : range.to;
  return most > 0 && shown.some((level) => isWithin({ from, to }, level)) ? { from, to } : null;
}

/** With one more generation on both sides. Null when all are shown. */
export function wider(levels, { from, to }) {
  const older = levels.filter((level) => level < from);
  const younger = levels.filter((level) => level > to);
  if (!older.length && !younger.length) return null;
  return {
    from: older.length > 1 ? older.at(-1) : -Infinity,
    to: younger.length > 1 ? younger[0] : Infinity,
  };
}
