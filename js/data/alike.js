// People who may be one person although their data are not exactly the same, such as Jan and Jan Adam born in the same year.
// The site never joins them. The card only says so, and while editing someone can link them, after which their data are the same (match.js).
import { parseDate } from '../family/dates.js';
import { linkEnds } from '../family/links.js';
import { groupBy } from '../lib/collections.js';
import { fold } from '../lib/text.js';
import { agree, canBeSame, dateFits, firstNameOf, samePerson, surnameOf } from './match.js';

const DATES = ['birth_date', 'death_date'];

/** The birth surnames when both have one, or else any that the two share. */
function haveSameSurname(p, q) {
  const isOneMissing = [p, q].some((x) => !fold(x.birth_name));
  return surnameOf(p) === surnameOf(q) || (isOneMissing && fold(p.last_name) === fold(q.last_name));
}

/** Nothing in the names, dates and sex of the two contradicts: they are the same, less exact or missing in one of them. */
const canBeOne = (p, q) =>
  (!p.sex || !q.sex || p.sex === q.sex) &&
  DATES.every((field) => dateFits(p, q, field)) &&
  agree(fold(p.first_name), fold(q.first_name), ' ') &&
  (!surnameOf(p) || !surnameOf(q) || haveSameSurname(p, q));

/** All they have in common, except a relative. */
const haveSameYear = (p, q) => DATES.some((field) => parseDate(p[field]) && parseDate(q[field]));

/** IDs of those who have the same parent, partner or child as the person `id`. */
export function withSameRelative({ parentChild, partnerships }, id) {
  const roles = [...parentChild, ...partnerships].flatMap((link) => {
    const [a, b] = linkEnds(link);
    const isParent = 'parent_id' in link;
    return [
      { id: a, relative: `${isParent ? 'child' : 'partner'} ${b}` },
      { id: b, relative: `${isParent ? 'parent' : 'partner'} ${a}` },
    ];
  });
  const own = new Set(roles.filter((role) => role.id === id).map((role) => role.relative));
  return new Set(roles.filter((role) => own.has(role.relative)).map((role) => role.id));
}

/** Two people who are not certainly one, but may be. `isNear`: tells whether they have a relative in common. */
const mayBeOne = (p, q, isNear) =>
  !!firstNameOf(p) &&
  !!firstNameOf(q) &&
  canBeOne(p, q) &&
  ((!!surnameOf(p) && !!surnameOf(q) && haveSameYear(p, q)) || isNear());

/** Everyone in the tree with someone alike: [person, person]. */
export function alikePairs(data) {
  const near = new Map();
  const nearTo = (id) => {
    if (!near.has(id)) near.set(id, withSameRelative(data, id));
    return near.get(id);
  };
  const isPair = (p, q) => {
    const isNear = () => nearTo(p.id).has(q.id);
    return mayBeOne(p, q, isNear) && !samePerson(p, q) && !(canBeSame(p, q) && isNear());
  };
  // Those alike share the first of their first names, and it takes long to compare everyone with everyone.
  return [...groupBy(data.people, firstNameOf).values()].flatMap((list) =>
    list.flatMap((p, i) =>
      list
        .slice(i + 1)
        .filter((q) => isPair(p, q))
        .map((q) => [p, q]),
    ),
  );
}

/**
 * `person`: as typed on the card, `sources`: positions of the files they are or will be in, `email`: the address typed there, `related`: IDs of those who have a relative in common with them.
 * Returns { same, alike }: people who will be one with them, and those who only may be.
 */
export function findAlike(
  data,
  person,
  { email = '', sources = person.sources, related = withSameRelative(data, person.id) } = {},
) {
  const others = data.people.filter((q) => q.id !== person.id);
  const isNear = (q) => !!person.first_name && !!q.first_name && related.has(q.id);
  /** In one file an address can have one owner, so there it is refused. */
  const hasAddress = (q) =>
    !!email &&
    !q.sources.some((i) => sources.includes(i)) &&
    q.sources.some((i) => data.emailIn(q.id, i) === email);
  const isSame = (q) => hasAddress(q) || samePerson(person, q) || (isNear(q) && canBeSame(person, q));
  const same = others.filter(isSame);
  const alike = others.filter((q) => !same.includes(q) && mayBeOne(person, q, () => isNear(q)));
  return { same, alike };
}
