// Files know nothing about each other. The same person is recognised by e-mail address, or by first name, surname
// (see haveSameSurname) and at least the year of birth or of death. The second name may be missing.
// The third way is one relative in common, when neither the names nor the dates of the two differ. The first of these that is met decides.
import { parseDate } from '../family/dates.js';
import { groupBy, unique } from '../lib/collections.js';
import { fold } from '../lib/text.js';

/** The same for a man and a woman: Kowalski and Kowalska. Only for showing surnames: people with different endings are never joined. */
export const surnameKey = (surname) => fold(surname).replace(/(s|c|dz)ka\b/g, '$1ki');

/** One of the two may be missing or less exact. */
export const agree = (a, b, separator) =>
  !a || !b || a === b || a.startsWith(b + separator) || b.startsWith(a + separator);

/** What the site recognises people by, besides the surnames, which stand for each other: see haveSameSurname. */
export const PLAIN_IDENTITY = ['first_name', 'birth_date', 'death_date', 'sex'];
export const IDENTITY = [...PLAIN_IDENTITY, 'last_name', 'birth_name'];

/** The birth surname when it differs from the usual one: there is no point in repeating it next to the name. */
export const earlierSurname = (p) =>
  surnameKey(p.birth_name) !== surnameKey(p.last_name) ? p.birth_name : '';
/** Exactly as written, apart from letter case and diacritics: Kowalski and Kowalska are different. */
export const surnameOf = (p) => fold(p.birth_name) || fold(p.last_name);
/** Birth surnames when both have one. When one is missing, the current one stands for it, and the same current surnames are enough too. */
const haveSameSurname = (p, q) => {
  const [a, b] = [p, q].map(surnameOf);
  const isOneMissing = [p, q].some((x) => !fold(x.birth_name));
  return !!a && !!b && (a === b || (isOneMissing && fold(p.last_name) === fold(q.last_name)));
};

export const firstNameOf = (p) => fold(p.first_name).split(' ')[0];
const DATES = ['birth_date', 'death_date'];
/** A rough year, e.g. "ca. 1890", only gives an idea, so here it is the same as no date. So is a text that is not a date. */
const datesOf = (p, q, field) => [p, q].map((x) => parseDate(x[field]));
/** The date of death stands for the date of birth when one of the two has no date of birth. */
const haveSameYear = (p, q) => DATES.some((field) => datesOf(p, q, field).every(Boolean));
/** The same or missing in one of the two. A year is the same as any day of it. */
export const dateFits = (p, q, field) => agree(...datesOf(p, q, field), '-');
export const datesAgree = (p, q) => DATES.every((field) => dateFits(p, q, field));

/**
 * The one comparison for both ways without an e-mail address: the first name (Jan agrees with Jan Adam), the surname, both dates
 * and the sex are the same or missing in one of the two. Nothing else counts, not even the place of birth.
 */
export const canBeSame = (p, q) =>
  (!p.sex || !q.sex || p.sex === q.sex) &&
  datesAgree(p, q) &&
  agree(fold(p.first_name), fold(q.first_name), ' ') &&
  (!surnameOf(p) || !surnameOf(q) || haveSameSurname(p, q));

/** Enough is known to recognise this person without a relative in common. */
export const isKnown = (p) =>
  !!firstNameOf(p) && !!surnameOf(p) && DATES.some((field) => parseDate(p[field]));
export const samePerson = (p, q) => canBeSame(p, q) && haveSameYear(p, q) && isKnown(p) && isKnown(q);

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

/** The same birth surnames go before the same current ones, which tell less. */
function groupsByIdentity(files) {
  const entries = files.flatMap(({ tree }, file) => tree.people.filter(isKnown).map((p) => ({ ...p, file })));
  const hasManyFiles = (list) => list.some(({ file }) => file !== list[0].file);
  const pairsBy = (keyOf) =>
    [...groupBy(entries, keyOf).values()].filter(hasManyFiles).flatMap(pairsByDetails);
  return [...pairsBy((p) => `${firstNameOf(p)}|${surnameOf(p)}`), ...pairsBy(firstNameOf)];
}

/**
 * Pairs of the same people. Anyone who matches two people who contradict each other (e.g. Jan against Jan Adam and Jan Piotr, or Kowalska against two with other birth surnames) is joined
 * with neither, and nobody is joined with one of two people from the same file.
 */
function pairsByDetails(list) {
  const matches = new Map(list.map((x) => [x, list.filter((y) => y !== x && samePerson(x, y))]));
  const isClear = (x) => matches.get(x).every((a) => matches.get(x).every((b) => canBeSame(a, b)));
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

/** Person → their relatives of each kind: { parent, child, partner } with IDs. */
function relativesIn(files) {
  const relatives = new Map(
    files.flatMap(({ tree }) => tree.people.map(({ id }) => [id, { parent: [], child: [], partner: [] }])),
  );
  const add = (id, kind, other) => relatives.has(other) && relatives.get(id)?.[kind].push(other);
  for (const { tree } of files) {
    for (const { parent_id: parent, child_id: child } of tree.parentChild) {
      add(child, 'parent', parent);
      add(parent, 'child', child);
    }
    for (const { a_id: a, b_id: b } of tree.partnerships) {
      add(a, 'partner', b);
      add(b, 'partner', a);
    }
  }
  return relatives;
}

/**
 * Joins the parents, partners or children of someone already joined when their names and dates do not differ, and then theirs in turn.
 * When two relatives fit, such as two daughters called Ola, nobody is joined.
 */
function joinByRelatives(files, { join, groups, membersOf }) {
  if (files.length < 2) return;
  const byId = new Map(files.flatMap(({ tree }) => tree.people.map((p) => [p.id, p])));
  const fileOf = new Map(files.flatMap(({ tree }, i) => tree.people.map((p) => [p.id, i])));
  const relatives = relativesIn(files);
  const areAlike = (a, b) => canBeSame(byId.get(a), byId.get(b));
  const pairsOf = (a, b) =>
    ['parent', 'child', 'partner'].flatMap((kind) => {
      const isFree = (id, other) => !membersOf(id).some((x) => fileOf.get(x) === fileOf.get(other));
      const ours = relatives.get(a)[kind].filter((id) => isFree(id, b));
      const theirs = relatives.get(b)[kind].filter((id) => isFree(id, a));
      const like = (id, list) => list.filter((x) => areAlike(id, x));
      return ours.flatMap((x) => {
        const [y, another] = like(x, theirs);
        return y && !another && like(y, ours).length === 1 ? [[x, y]] : [];
      });
    });
  /** Someone without data may fit two people from two other files who do not fit each other. */
  const joinAll = ([x, y]) =>
    membersOf(x).every((a) => membersOf(y).every((b) => areAlike(a, b))) && join([x, y]);
  let next = groups();
  while (next.length) {
    const pairs = next.flatMap((group) =>
      group.flatMap((a, i) => group.slice(i + 1).flatMap((b) => pairsOf(a, b))),
    );
    next = unique(pairs.filter(joinAll).map(([x]) => x)).map(membersOf);
  }
}

/** Groups of IDs of the same people, at most one from each file. The most reliable signs go first: e-mail, then personal data, then a relative in common. */
export function matchPeople(files) {
  const found = grouping(files);
  [...groupsByEmail(files), ...groupsByIdentity(files)].forEach(found.join);
  joinByRelatives(files, found);
  return found.groups();
}
