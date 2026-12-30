// Files know nothing about each other. The same person is recognised by e-mail address, or by first name, birth surname
// (the current one if missing) and at least the year of birth or of death. The second name may be missing.
// Whoever that is not enough for may be told by their relatives: see match-family.js.
import { parseDate, readDate } from '../family/dates.js';
import { groupBy, unique } from '../lib/collections.js';
import { fold } from '../lib/text.js';
import { agree, joinByFamily, nameKey, surnameKey } from './match-family.js';

export const IDENTITY = ['first_name', 'last_name', 'birth_name', 'birth_date', 'death_date'];

/** The birth surname when it differs from the usual one: there is no point in repeating it next to the name. */
export const earlierSurname = (p) =>
  surnameKey(p.birth_name) !== surnameKey(p.last_name) ? p.birth_name : '';
/** Exactly as written, apart from letter case and diacritics: Kowalski and Kowalska are different. */
export const surnameOf = (p) => nameKey(p.birth_name || p.last_name);

/** What has to be the same, next to a year: see haveSameYear. The rest only must not contradict: see detailsAgree. */
const identityKey = (p) => {
  const parts = [nameKey(p.first_name).split(' ')[0], surnameOf(p)];
  return parts.every(Boolean) ? parts.join('|') : '';
};
/** A rough year, e.g. "ca. 1890", tells something only when both have the same one. */
const datesOf = (p, q, field) => {
  const [a, b] = [p, q].map((x) => readDate(x[field]));
  return a === b ? [a, b] : [p, q].map((x) => parseDate(x[field]));
};
/** The date of death decides only when one of the two has no date of birth. */
const datesToCompare = (p, q) => {
  const births = datesOf(p, q, 'birth_date');
  return births.every(Boolean) ? births : datesOf(p, q, 'death_date');
};
const haveSameYear = (p, q) => datesToCompare(p, q).every(Boolean);
/** Jan agrees with Jan Adam, and a year with any day of it. Nothing else counts, not even the place of birth. */
const detailsAgree = (p, q) =>
  agree(fold(p.first_name), fold(q.first_name), ' ') && agree(...datesToCompare(p, q), '-');
const isMatch = (p, q) => haveSameYear(p, q) && detailsAgree(p, q);

/** No date of one contradicts that of the other. A missing one says nothing. */
export const datesAgree = (p, q) =>
  ['birth_date', 'death_date'].every((field) => agree(...datesOf(p, q, field), '-'));

export const isKnown = (p) => !!identityKey(p) && [p.birth_date, p.death_date].some((date) => readDate(date));
export const samePerson = (a, b) => isKnown(a) && identityKey(a) === identityKey(b) && isMatch(a, b);

function groupsByEmail(files) {
  const accounts = files.flatMap(({ tree }) =>
    [...groupBy(tree.accounts, (a) => a.email)]
      .map(([email, list]) => ({ email, people: unique(list.map((a) => a.person)) }))
      .filter(({ people }) => people.length === 1),
  );
  return [...groupBy(accounts, (a) => a.email).values()]
    .filter((list) => list.length > 1)
    .map((list) => list.map((a) => a.people[0]));
}

function groupsByIdentity(files) {
  const entries = files.flatMap(({ tree }, file) =>
    tree.people.filter(isKnown).map((p) => ({ ...p, file, key: identityKey(p) })),
  );
  return [...groupBy(entries, (x) => x.key).values()]
    .filter((list) => list.length > 1)
    .flatMap(pairsByDetails);
}

/**
 * Pairs of the same people. Anyone who matches two people who contradict each other (e.g. Jan against Jan Adam and Jan Piotr) is joined
 * with neither, and nobody is joined with one of two people from the same file.
 */
function pairsByDetails(list) {
  const matches = new Map(list.map((x) => [x, list.filter((y) => y !== x && isMatch(x, y))]));
  const isClear = (x) => matches.get(x).every((a) => matches.get(x).every((b) => detailsAgree(a, b)));
  const isOnly = (x, y) =>
    x.file !== y.file && matches.get(x).filter(({ file }) => file === y.file).length === 1;
  const clear = list.filter(isClear);
  return clear.flatMap((x, i) =>
    clear
      .slice(i + 1)
      .filter((y) => matches.get(x).includes(y) && isOnly(x, y) && isOnly(y, x))
      .map((y) => [x.id, y.id]),
  );
}

/** Collects the groups. `join` adds one and returns whether that was possible: a group has at most one entry from each file. */
function grouping(files) {
  const fileOf = new Map(files.flatMap(({ tree }, i) => tree.people.map((p) => [p.id, i])));
  const groupOf = new Map();
  const membersOf = (id) => groupOf.get(id) || [id];
  const join = (ids) => {
    const group = unique(ids.flatMap(membersOf));
    if (new Set(group.map((id) => fileOf.get(id))).size < group.length) return false;
    group.forEach((id) => groupOf.set(id, group));
    return true;
  };
  return { membersOf, join, groups: () => unique(groupOf.values()) };
}

/** Groups of IDs of the same people, at most one from each file. The most reliable signs go first: e-mail, then personal data and relatives. */
export function matchPeople(files) {
  const found = grouping(files);
  [...groupsByEmail(files), ...groupsByIdentity(files)].forEach(found.join);
  joinByFamily(files, found);
  return found.groups();
}
