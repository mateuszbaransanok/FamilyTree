// Simple counts: names, places, years and months of birth, as [{ name, label, people }].
import { parseDate, yearOf } from '../family/dates.js';
import { groupBy } from '../lib/collections.js';
import { fold } from '../lib/text.js';
import { townQuery } from '../map/places.js';

const TOP = 8;

/** Groups that differ only in letter case or accents are one, named after the most common spelling. */
function top(list) {
  return [...groupBy(list, ({ text }) => fold(text)).values()]
    .map((same) => {
      const spellings = [...groupBy(same, ({ text }) => text)].sort((a, b) => b[1].length - a[1].length);
      return { name: spellings[0][0], people: same.map(({ id }) => id) };
    })
    .sort((a, b) => b.people.length - a.people.length || a.name.localeCompare(b.name))
    .slice(0, TOP);
}

const texts = (people, textOf) =>
  people.map((p) => ({ id: p.id, text: textOf(p) })).filter(({ text }) => text);

export const topNames = (people) => top(texts(people, (p) => (p.first_name || '').trim().split(/\s+/)[0]));
export const topPlaces = (people) => top(texts(people, (p) => townQuery(p.birth_place || '')));

const PERIODS = [10, 20, 50, 100];
const MAX_PERIODS = 10;

/** Equal periods from the first birth to the last one, also those with nobody. `label`: the year a period starts. */
export function periods(people) {
  const born = people
    .map((p) => ({ id: p.id, year: Number(yearOf(p.birth_date)) }))
    .filter(({ year }) => year);
  if (!born.length) return [];
  const [first, last] = [Math.min, Math.max].map((edge) => edge(...born.map(({ year }) => year)));
  const startOf = (step) => Math.floor(first / step) * step;
  const countOf = (step) => Math.floor((last - startOf(step)) / step) + 1;
  const step = PERIODS.find((x) => countOf(x) <= MAX_PERIODS) || PERIODS.at(-1);
  return Array.from({ length: countOf(step) }, (_, i) => {
    const from = startOf(step) + i * step;
    const isWithin = ({ year }) => year >= from && year < from + step;
    return {
      name: `${from}–${from + step - 1}`,
      label: from,
      people: born.filter(isWithin).map(({ id }) => id),
    };
  });
}

export function months(people, lang) {
  const nameOf = new Intl.DateTimeFormat(lang, { month: 'short', timeZone: 'UTC' });
  const monthOf = (p) => Number((parseDate(p.birth_date) || '').split('-')[1]) || 0;
  const byMonth = groupBy(people, monthOf);
  return Array.from({ length: 12 }, (_, i) => ({
    name: nameOf.format(new Date(Date.UTC(2001, i, 1))),
    people: (byMonth.get(i + 1) || []).map((p) => p.id),
  }));
}

// ---- What the list of people behind a bar says about each of them, and in what order: { text, value } ----
export function birthYear(p) {
  const year = yearOf(p.birth_date);
  return { text: year || '', value: year ? -year : -Infinity };
}

/** People with the same birthday stand next to each other. */
export function birthday(p, lang) {
  const [, month, day] = (parseDate(p.birth_date) || '').split('-').map(Number);
  if (!day) return { text: '', value: -Infinity };
  const show = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return { text: show.format(new Date(Date.UTC(2000, month - 1, day))), value: -(month * 100 + day) };
}
