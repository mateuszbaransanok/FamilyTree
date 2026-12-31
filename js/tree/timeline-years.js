// The year each person stands at: their own, or one worked out from the closest relatives.
import { parseDate, yearOf } from '../family/dates.js';

const GENERATION = 28;
const DEFAULT_YEAR = 1980;

/** With the month as a fraction, or null. */
function knownYear(p) {
  const [year, month = 1] = (parseDate(p.birth_date) || yearOf(p.birth_date)).split('-').map(Number);
  return year ? year + (month - 1) / 12 : null;
}

/** The middle one, so that a single wrong date in the family does not move the others. */
function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const half = (sorted.length - 1) / 2;
  return (sorted[Math.floor(half)] + sorted[Math.ceil(half)]) / 2;
}

/** Like the partners, or without them like the brothers and sisters. Only without both, a generation away from the parents and children. */
function guess(ix, id, years) {
  const from = (ids, shift = 0) => ids.filter((x) => years.has(x)).map((x) => years.get(x) + shift);
  const line = () => [...from(ix.parents(id), GENERATION), ...from(ix.children(id), -GENERATION)];
  const known = [from(ix.mates(id)), from(ix.siblings(id)), line()].find((found) => found.length);
  return known ? median(known) : null;
}

/** Person → year. Spreads from people with a date, one step of kinship at a time. */
export function birthYears(ix) {
  const years = new Map();
  for (const [id, p] of ix.byId) {
    const year = knownYear(p);
    if (year) years.set(id, year);
  }
  const waiting = new Set([...ix.byId.keys()].filter((id) => !years.has(id)));
  while (waiting.size) {
    const guessed = [...waiting].map((id) => [id, guess(ix, id, years)]).filter(([, year]) => year !== null);
    if (!guessed.length) guessed.push([[...waiting][0], DEFAULT_YEAR]); // a family with no dates at all
    for (const [id, year] of guessed) {
      years.set(id, year);
      waiting.delete(id);
    }
  }
  return years;
}
