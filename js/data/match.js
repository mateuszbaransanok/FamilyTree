// Nothing in the files says which entries are about one person. They are recognised by the data alone, in one file as well as in several,
// and only two entries are compared at a time, so opening or closing another file does not change what they are to each other.
// One of three is enough: the same e-mail address; the same first name, surname and date; one relative in common, when these three
// are the same, even if some are missing in both. "The same" is exactly the same: 1950 is not 12.03.1950, and Jan is not Jan Adam.
// People who are only alike get a hint on the card, see alike.js.
import { knownName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { parseDate } from '../family/dates.js';
import { linkEnds, pairKey } from '../family/links.js';
import { groupBy, unique } from '../lib/collections.js';
import { fold } from '../lib/text.js';

/** The same for a man and a woman: Kowalski and Kowalska. Only for showing surnames: people with different endings are never joined. */
export const surnameKey = (surname) => fold(surname).replace(/(s|c|dz)ka\b/g, '$1ki');

/** One of the two may be missing or less exact. */
export const agree = (a, b, separator) =>
  !a || !b || a === b || a.startsWith(b + separator) || b.startsWith(a + separator);

/** What the site recognises people by. */
export const IDENTITY = ['first_name', 'last_name', 'birth_name', 'birth_date', 'death_date', 'sex'];

/** The birth surname when it differs from the usual one: there is no point in repeating it next to the name. */
export const earlierSurname = (p) =>
  surnameKey(p.birth_name) !== surnameKey(p.last_name) ? p.birth_name : '';
/** The birth surname, or the current one for those without it. Apart from letter case and diacritics exactly as written: Kowalski and Kowalska are different. */
export const surnameOf = (p) => fold(p.birth_name) || fold(p.last_name);
export const firstNameOf = (p) => fold(p.first_name).split(' ')[0];
/** “born Smith” when the surname at birth was another one. */
export const bornAs = (p) => knownName(p) && earlierSurname(p) && tr`born ${p.birth_name}`;

/** Of birth, or of death when that one is missing. A rough year, e.g. "ca. 1890", only gives an idea, so it is the same as no date. */
function dateOf(p) {
  const [born, died] = [p.birth_date, p.death_date].map(parseDate);
  if (born) return `born ${born}`;
  return died ? `died ${died}` : '';
}
const identityOf = (p) => [fold(p.first_name), surnameOf(p), dateOf(p)].join('|');

/** The same or missing in one of the two. A year is the same as any day of it. */
export const dateFits = (p, q, field) => agree(...[p, q].map((x) => parseDate(x[field])), '-');

/** The one comparison for both ways without an e-mail address. The sex and the date of death may be missing, but may not contradict each other. */
export const canBeSame = (p, q) =>
  identityOf(p) === identityOf(q) && (!p.sex || !q.sex || p.sex === q.sex) && dateFits(p, q, 'death_date');

/** Enough is known to recognise this person without a relative in common. */
export const isKnown = (p) => !!firstNameOf(p) && !!surnameOf(p) && !!dateOf(p);
export const samePerson = (p, q) => isKnown(p) && canBeSame(p, q);

const pairsOf = (list) => list.flatMap((x, i) => list.slice(i + 1).map((y) => [x, y]));

/** An address that one file gives to several people tells nothing about them. */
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

/** Collects the groups. `join` adds one, unless two of these people are a parent and a child or a couple. */
function grouping(files) {
  const related = new Set(
    files.flatMap(({ tree }) =>
      [...tree.parentChild, ...tree.partnerships].map((link) => pairKey(...linkEnds(link))),
    ),
  );
  const groupOf = new Map();
  const membersOf = (id) => groupOf.get(id) || [id];
  /** Returns true when this joined someone. */
  const join = (ids) => {
    const group = unique(ids.flatMap(membersOf));
    if (group.length === membersOf(ids[0]).length) return false;
    if (pairsOf(group).some(([a, b]) => related.has(pairKey(a, b)))) return false;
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
 * Joins the parents, partners and children of one person who have the same data, and then theirs in turn. Those without a first name
 * only between files, and only when each file has one such relative, because every unknown child of the same parents looks alike.
 */
function joinByRelatives(files, { join, membersOf }) {
  const relatives = relativesIn(files);
  const entries = files.flatMap(({ tree }, file) =>
    tree.people.map((p) => ({ p, file, isNamed: !!firstNameOf(p), key: identityOf(p) })),
  );
  const pairsAround = () => {
    const near = entries.flatMap((entry) =>
      Object.entries(relatives.get(entry.p.id)).flatMap(([kind, ids]) =>
        unique(ids.map((id) => membersOf(id)[0])).map((id) => ({ ...entry, about: `${kind} ${id}` })),
      ),
    );
    const byData = groupBy(near, ({ key, about, isNamed, p }) => `${about}|${key}|${isNamed || p.sex}`);
    return [...byData.values()]
      .filter((list) => list[0].isNamed || new Set(list.map(({ file }) => file)).size === list.length)
      .flatMap(pairsOf)
      .filter(([a, b]) => canBeSame(a.p, b.p));
  };
  let hasJoined = true;
  while (hasJoined) hasJoined = pairsAround().filter(([a, b]) => join([a.p.id, b.p.id])).length > 0;
}

/** Groups of IDs of the entries that are about the same person. */
export function matchPeople(files) {
  const found = grouping(files);
  groupsByEmail(files).forEach(found.join);
  const known = files.flatMap(({ tree }) => tree.people.filter(isKnown));
  for (const list of groupBy(known, identityOf).values())
    pairsOf(list)
      .filter(([p, q]) => canBeSame(p, q))
      .forEach(([p, q]) => found.join([p.id, q.id]));
  joinByRelatives(files, found);
  return found.groups();
}
