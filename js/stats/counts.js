// Simple counts: names, places, dates, missing data and data to check, as [{ name, label, people }].
import { LABELS } from '../person/labels.js';
import { isEarlier, parseDate, readDate, yearOf } from '../family/dates.js';
import { gravePinOf } from '../data/fields.js';
import { isDead } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';
import { fold } from '../lib/text.js';
import { townQuery } from '../map/places.js';
import { yearsBetween } from './measures.js';
import { lateBirths, oddYears, unclearDates, wrongAges } from '../person/age-check.js';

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

const YEARS_APART = [5, 10, 20, 50, 100];
const MAX_YEARS_SHOWN = 8; // more would not fit on a phone

/** The first and the last year of a life, or null when one of them is not known or hardly possible: 0194 would stretch the chart over all the centuries. */
function lifeOf(p, now) {
  const born = Number(yearOf(p.birth_date));
  const died = Number(yearOf(p.death_date));
  if (!born || (isDead(p) && !died) || oddYears(p).length) return null;
  return { id: p.id, born, last: died || now };
}

/** Who lived in round years, the same distance apart, and who lives now. */
export function living(people, now = new Date().getFullYear()) {
  const lives = people.map((p) => lifeOf(p, now)).filter(Boolean);
  if (!lives.length) return [];
  const first = Math.min(...lives.map(({ born }) => born));
  const roundYears = (step) => {
    const from = Math.ceil(first / step) * step;
    return Array.from({ length: Math.max(0, Math.ceil((now - from) / step)) }, (_, i) => from + i * step);
  };
  const step = YEARS_APART.find((x) => roundYears(x).length < MAX_YEARS_SHOWN) || YEARS_APART.at(-1);
  return [...roundYears(step), now].map((year) => ({
    name: String(year),
    people: lives.filter(({ born, last }) => born <= year && year <= last).map(({ id }) => id),
  }));
}

/** What could still be filled in, without the things that nobody lacks. */
export function missing(people, ix) {
  const isBuried = (p) => p.cemetery || gravePinOf(p);
  const isRough = (date) => !!readDate(date) && !parseDate(date);
  /** 0: nothing is known, 1: the year, 2: also the month, 3: the whole date. A rough year is none of these. */
  const exactness = (date) =>
    isRough(date) ? null : (parseDate(date) || yearOf(date)).split('-').filter(Boolean).length;
  const isMarriedWoman = (p) => p.sex === 'F' && ix.partners(p.id).length > 0;
  const lacking = [
    [LABELS.first_name, (p) => !p.first_name],
    [LABELS.last_name, (p) => !p.last_name],
    [LABELS.birth_name, (p) => isMarriedWoman(p) && !p.birth_name],
    [LABELS.sex, (p) => !p.sex],
    [LABELS.birth_date, (p) => exactness(p.birth_date) === 0],
    [tr`Uncertain date of birth`, (p) => isRough(p.birth_date)],
    [tr`Month of birth`, (p) => exactness(p.birth_date) === 1],
    [tr`Day of birth`, (p) => exactness(p.birth_date) === 2],
    [LABELS.birth_place, (p) => !p.birth_place],
    [tr`Parents`, (p) => !ix.parents(p.id).length],
    [LABELS.photo, (p) => !p.photo],
    [LABELS.address, (p) => !isDead(p) && !p.address],
    [LABELS.death_date, (p) => isDead(p) && exactness(p.death_date) === 0],
    [tr`Uncertain date of death`, (p) => isRough(p.death_date)],
    [tr`Month of death`, (p) => exactness(p.death_date) === 1],
    [tr`Day of death`, (p) => exactness(p.death_date) === 2],
    [LABELS.cemetery, (p) => isDead(p) && !isBuried(p)],
    [LABELS.grave_pin, (p) => isDead(p) && !!p.cemetery && !gravePinOf(p)],
    [LABELS.grave_photo, (p) => isDead(p) && !p.grave_photo],
  ];
  return lacking
    .map(([name, isLacking]) => ({ name, people: people.filter(isLacking).map(({ id }) => id) }))
    .filter((row) => row.people.length);
}

const LONG_LIFE = 100; // few people live longer, so most likely nobody has entered the death

/** Whoever is that old and has no death entered. A year hardly possible is told about on its own. */
const isVeryOld = (p, today) =>
  !isDead(p) && !oddYears(p).length && yearsBetween(p.birth_date, today) > LONG_LIFE;

/** What may be wrong. `conflicts`: people whose files have conflicting data, see js/person/conflicts.js. */
export function toCheck(people, ix, conflicts, today = new Date().toISOString().slice(0, 10)) {
  const checks = [
    [tr`Conflicting data in files`, (p) => conflicts.has(p.id)],
    [tr`Parent not older than a child`, (p) => wrongAges(ix, p.id, 'child').length > 0],
    [tr`Born after a parent died`, (p) => lateBirths(ix, p.id, 'parent').length > 0],
    [tr`Death before birth`, (p) => isEarlier(p.death_date, p.birth_date)],
    [tr`Living and over 100 years old`, (p) => isVeryOld(p, today)],
    [tr`Date not clear`, (p) => unclearDates(p).length > 0],
    [tr`Year to check`, (p) => oddYears(p).length > 0],
  ];
  return checks
    .map(([name, isWrong]) => ({ name, people: people.filter(isWrong).map(({ id }) => id) }))
    .filter((row) => row.people.length);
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
