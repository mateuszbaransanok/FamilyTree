// What can be measured in a family. Every measure gives entries { value, people, who }.
// `people`: everyone the entry is about, `who`: the one it is counted for when groups are compared.
// Years have also `exact`, the value before rounding, so that the average is not too low.
import { parseDate, yearOf } from '../family/dates.js';
import { isDead } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { couplesOf } from '../tree/timeline-families.js';

const datePart = (date) => (parseDate(date) || yearOf(date)).split('-').map(Number);

/** Years from one date to another, exact when both have at least the month. Null when one of them is not known. */
export function yearsBetween(from, to) {
  const [a, b] = [datePart(from), datePart(to)];
  if (!a[0] || !b[0]) return null;
  if (a.length < 2 || b.length < 2) return b[0] - a[0];
  const months = (b[0] - a[0]) * 12 + b[1] - a[1];
  return (months + ((b[2] || 15) - (a[2] || 15)) / 31) / 12;
}

/** Age, the way people say it: only the years that have passed. */
const ageOf = (years) => ({ value: years && Math.floor(years), exact: years });
/** Time between two births, to the nearest year. */
const gapOf = (years) => ({ value: years && Math.round(years), exact: years });

const today = () => new Date().toISOString().slice(0, 10);

/** Values outside the limits come from mistakes in dates. */
const collect = (candidates, [least, most]) =>
  candidates.filter(({ value }) => value !== null && value >= least && value <= most);

const everyone = (ix) => [...ix.byId.values()];
const isOwnChild = (ix, parent, child) => ix.parentKind(parent, child) !== 'step';

const parentsKey = (ix, id) => [...ix.biological(id)].sort().join(' ');

/** Children of the same parents, from the oldest. */
export function siblingGroups(ix) {
  const groups = new Map();
  for (const id of ix.byId.keys()) {
    const key = parentsKey(ix, id);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, new Set([id, ...ix.siblings(id)]));
  }
  return [...groups].map(([key, ids]) => {
    const own = [...ids].filter((id) => parentsKey(ix, id) === key);
    const order = new Map(ix.children(key.split(' ')[0]).map((id, i) => [id, i]));
    return own.sort((a, b) => order.get(a) - order.get(b));
  });
}

const life = (ix) =>
  collect(
    everyone(ix)
      .filter(isDead)
      .map((p) => {
        const years = yearsBetween(p.birth_date, p.death_date);
        return { ...ageOf(years), people: [p.id], who: p.id };
      }),
    [0, 122],
  );

const age = (ix) =>
  collect(
    everyone(ix)
      .filter((p) => !isDead(p))
      .map((p) => {
        const years = yearsBetween(p.birth_date, today());
        return { ...ageOf(years), people: [p.id], who: p.id };
      }),
    [0, 110],
  );

/** `older`: M, F or nothing when they are the same age or the sex is not known. */
const coupleGap = (ix) =>
  collect(
    couplesOf(ix).map(({ ids: [a, b] }) => {
      const [p, q] = [ix.byId.get(a), ix.byId.get(b)];
      const years = yearsBetween(p.birth_date, q.birth_date);
      const [first, second] = years >= 0 ? [p, q] : [q, p];
      const isMixed = p.sex && q.sex && p.sex !== q.sex;
      const gap = gapOf(years && Math.abs(years));
      return {
        ...gap,
        people: [first.id, second.id],
        who: first.id,
        older: isMixed && gap.value ? first.sex : '',
      };
    }),
    [0, 70],
  );

const firstChild = (ix) =>
  collect(
    everyone(ix).flatMap((p) => {
      const child = ix.children(p.id).find((id) => ix.parentKind(p.id, id) === 'biological');
      if (!child) return [];
      const years = yearsBetween(p.birth_date, ix.byId.get(child).birth_date);
      return [{ ...ageOf(years), people: [p.id, child], who: p.id }];
    }),
    [10, 90],
  );

const siblingGap = (ix) =>
  collect(
    siblingGroups(ix).flatMap((ids) =>
      ids.slice(1).map((id, i) => {
        const years = yearsBetween(ix.byId.get(ids[i]).birth_date, ix.byId.get(id).birth_date);
        return { ...gapOf(years), people: [ids[i], id], who: id };
      }),
    ),
    [0, 45],
  );

/** From the oldest to the youngest child of the same parents. */
const siblingSpan = (ix) =>
  collect(
    siblingGroups(ix)
      .map((ids) => ids.filter((id) => yearOf(ix.byId.get(id).birth_date)))
      .filter((ids) => ids.length > 2)
      .map((ids) => {
        const [first, last] = [ids[0], ids.at(-1)];
        const years = yearsBetween(ix.byId.get(first).birth_date, ix.byId.get(last).birth_date);
        return { ...gapOf(years), people: [first, last], who: first };
      }),
    [0, 45],
  );

/** How many of something each person has, without those who have none. */
const countEach = (countOf) => (ix) =>
  [...ix.byId.keys()]
    .map((id) => ({ value: countOf(ix, id), people: [id], who: id }))
    .filter(({ value }) => value > 0);

const childCount = countEach((ix, id) => ix.children(id).filter((child) => isOwnChild(ix, id, child)).length);

const grandchildrenOf = (ix, id) => [...new Set(ix.children(id).flatMap((child) => ix.children(child)))];
const grandchildCount = countEach((ix, id) => grandchildrenOf(ix, id).length);

/** The last day of a life, today for the living, or nothing when it is not known. */
const endOf = (p) => (isDead(p) ? p.death_date : today());

/** Only grandparents who lived to see it. */
const firstGrandchild = (ix) =>
  collect(
    everyone(ix).flatMap((p) => {
      const births = grandchildrenOf(ix, p.id)
        .map((id) => ({ id, years: yearsBetween(p.birth_date, ix.byId.get(id).birth_date) }))
        .filter(({ years }) => years !== null)
        .sort((a, b) => a.years - b.years);
      if (!births.length) return [];
      const [{ id, years }] = births;
      const left = yearsBetween(ix.byId.get(id).birth_date, endOf(p));
      return left === null || left < 0 ? [] : [{ ...ageOf(years), people: [p.id, id], who: p.id }];
    }),
    [20, 110],
  );

/** Counted when one of the two has died, because the others still have time ahead of them. 0 also when they never met. */
const timeTogether = (ix) =>
  collect(
    everyone(ix).flatMap((p) =>
      grandchildrenOf(ix, p.id).flatMap((id) => {
        const grandchild = ix.byId.get(id);
        const pair = [p, grandchild];
        if (!pair.some(isDead)) return [];
        const lefts = pair.map((x) => yearsBetween(grandchild.birth_date, endOf(x)));
        if (lefts.includes(null)) return [];
        return [{ ...ageOf(Math.max(0, Math.min(...lefts))), people: [p.id, id], who: p.id }];
      }),
    ),
    [0, 90],
  );

const partnerCount = countEach((ix, id) => ix.partners(id).length);

/**
 * In the order of the charts: from age, through couples to children and grandchildren.
 * `by`: the comparisons that tell something. A couple is a woman and a man at once, so the sex says nothing about it,
 * and an older generation always has more grandchildren.
 */
export const MEASURES = {
  age: {
    title: tr`Age of the living`,
    about: tr`How old they are today.`,
    read: age,
    by: ['sex', 'generation', 'family', 'chosen'],
  },
  life: {
    title: tr`Length of life`,
    about: tr`People who have died, with both dates known.`,
    read: life,
    by: ['sex', 'generation', 'family', 'chosen'],
  },
  partnerCount: {
    title: tr`Number of relationships`,
    about: tr`Marriages, partners and parents of the same child.`,
    read: partnerCount,
    by: [],
    isCount: true,
  },
  coupleGap: {
    title: tr`Age difference in couples`,
    about: tr`Married couples, partners and parents of the same child.`,
    read: coupleGap,
    by: ['generation', 'family', 'chosen'],
    isOfCouples: true,
  },
  firstChild: {
    title: tr`Age at the first child`,
    about: tr`How old the biological parents were when it was born.`,
    read: firstChild,
    by: ['sex', 'generation', 'family', 'chosen'],
  },
  childCount: {
    title: tr`Number of children`,
    about: tr`Only people who have any children in the tree.`,
    read: childCount,
    by: ['generation', 'family', 'chosen'],
    isCount: true,
  },
  siblingGap: {
    title: tr`Gap between children`,
    about: tr`Years from one child to the next one of the same parents.`,
    read: siblingGap,
    by: ['generation', 'family', 'chosen'],
  },
  siblingSpan: {
    title: tr`From the first to the last child`,
    about: tr`Years between the oldest and the youngest, when the same parents have at least three children.`,
    read: siblingSpan,
    by: ['generation', 'family', 'chosen'],
  },
  grandchildCount: {
    title: tr`Number of grandchildren`,
    about: tr`Only people who have any.`,
    read: grandchildCount,
    by: ['family', 'chosen'],
    isCount: true,
  },
  firstGrandchild: {
    title: tr`Age at the first grandchild`,
    about: tr`Only people who lived to see it.`,
    read: firstGrandchild,
    by: ['sex', 'generation', 'family', 'chosen'],
  },
  timeTogether: {
    title: tr`Grandparents and grandchildren together`,
    about: tr`How many years they both lived, when one of them has died. Zero also means that they never met.`,
    read: timeTogether,
    by: ['sex', 'generation', 'family', 'chosen'],
  },
};

/** Limits the entries to some people. A couple counts when at least one of the two is among them. */
export const entriesOf = (entries, ids, { isOfCouples } = {}) =>
  entries.filter(({ who, people }) => (isOfCouples ? people.some((id) => ids.has(id)) : ids.has(who)));

export const mean = (numbers) => numbers.reduce((sum, x) => sum + x, 0) / numbers.length;

export function summary(entries) {
  const values = entries.map(({ value }) => value).sort((a, b) => a - b);
  const half = values.length / 2;
  const median = Number.isInteger(half) ? (values[half - 1] + values[half]) / 2 : values[Math.floor(half)];
  const [least, most] = [values[0], values.at(-1)];
  // Someone aged 39.9 is shown as 39, and the average must not be above the highest value on the screen.
  const average = Math.max(least, Math.min(most, mean(entries.map(({ value, exact }) => exact ?? value))));
  return { count: values.length, least, most, median, average };
}

const STEPS = [1, 2, 5, 10, 20, 50, 100];
const MAX_BINS = 11;

/** Entries divided into equal ranges with round limits: [{ from, to, entries }], with no gaps between them. */
export function ranges(entries) {
  if (!entries.length) return [];
  const { least, most } = summary(entries);
  const startOf = (step) => Math.floor(least / step) * step;
  const countOf = (step) => Math.floor((most - startOf(step)) / step) + 1;
  const step = STEPS.find((x) => countOf(x) <= MAX_BINS) || STEPS.at(-1);
  return Array.from({ length: countOf(step) }, (_, i) => {
    const from = startOf(step) + i * step;
    const to = from + step - 1;
    return { from, to, entries: entries.filter(({ value }) => value >= from && value <= to) };
  });
}
