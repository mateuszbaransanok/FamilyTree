// Finding a person already in the tree: by name, year, place or closest relatives, the most likely ones first.
import { canBeSame, earlierSurname, samePerson } from '../data/match.js';
import { yearOf } from '../family/dates.js';
import { byName, fullName, knownName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { fold, inOneLine, matcher } from '../lib/text.js';

/** How many years younger than the first person the other one usually is: [least, most]. */
const AGE_GAPS = { child: [12, 75], partner: [-30, 30], parent: [-75, -12] };

/** Lists show no more people than this, and say how many are left. */
export const MAX_RESULTS = 60;

const wordsOf = (query) => fold(query).split(' ').filter(Boolean);

const firstNames = (ix, ids) =>
  ids.map((id) => ix.byId.get(id).first_name || fullName(ix.byId.get(id))).join(', ');

/** What tells apart people of the same name: the birth surname and the closest relatives. */
export function aboutPerson(ix, p) {
  const relatives = [
    [tr`parents`, ix.parents(p.id)],
    [tr`partners`, ix.partners(p.id)],
    [tr`children`, ix.children(p.id)],
  ]
    .filter(([, ids]) => ids.length)
    .slice(0, 2)
    .map(([title, ids]) => `${title}: ${firstNames(ix, ids)}`);
  const birthName = knownName(p) && earlierSurname(p) && tr`born ${p.birth_name}`;
  return inOneLine(birthName, ...relatives);
}

/** 0: the age fits the relation, 1: not known, 2: does not fit. */
function ageRank(anchor, relation, p) {
  const [mine, theirs] = [yearOf(anchor?.birth_date), yearOf(p.birth_date)];
  if (!relation || !mine || !theirs) return 1;
  const [least, most] = AGE_GAPS[relation];
  const gap = theirs - mine;
  return gap >= least && gap <= most ? 0 : 2;
}

/** People to choose from for a relation with `anchor`: first those whose age fits, then by name. */
export function likelyFirst(people, anchor, relation) {
  const rank = new Map(people.map((p) => [p, ageRank(anchor, relation, p)]));
  return [...people].sort((a, b) => rank.get(a) - rank.get(b) || byName(a, b));
}

const placesOf = (p) => unique([p.birth_place, p.address].filter(Boolean)).join(' · ');

/** The relatives and places that make this person fit the query, when the name and years on the list do not show it by themselves. */
export function reasonsFor(ix, p, query) {
  if (matcher(query)(nameWithYears(p))) return [];
  const words = wordsOf(query);
  return [aboutPerson(ix, p), placesOf(p)].filter((text) => words.some((word) => fold(text).includes(word)));
}

/**
 * Names that start with the typed words go first, then other matches, then matches by relatives and places.
 * `isByName`: only the name and years count.
 */
export function findPeople(ix, people, query, { isByName = false } = {}) {
  const words = wordsOf(query);
  if (!words.length) return people;
  const matches = matcher(query);
  const rankOf = (p) => {
    const names = `${nameWithYears(p)} ${p.birth_name}`;
    if (matches(names)) {
      const parts = fold(names).split(/[ (]/);
      return words.every((word) => parts.some((part) => part.startsWith(word))) ? 0 : 1;
    }
    return !isByName && matches(`${names} ${aboutPerson(ix, p)} ${placesOf(p)}`) ? 2 : 3;
  };
  return people
    .map((p) => ({ p, rank: rankOf(p) }))
    .filter(({ rank }) => rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map(({ p }) => p);
}

/** Everyone who is already the same to one of the people a new `relative` is added to: another child of the same parent and so on. */
export function sameRelatives(ix, anchor, { relation, other, spouse, children = [] }) {
  const listed = {
    child: () => [anchor.id, other].filter(Boolean).flatMap(ix.children),
    parent: () => [...[anchor.id, ...children].flatMap(ix.parents), ...(spouse ? ix.partners(spouse) : [])],
    partner: () => [...ix.partners(anchor.id), ...children.flatMap(ix.parents)],
  };
  return new Set(anchor ? listed[relation]() : []);
}

/**
 * People who may be the one being added, by the same rules as in different files: the same data with a year, or the same relative (`related`)
 * when nothing differs. The first name has to be known.
 */
export const namesakes = (people, person, related = new Set()) =>
  people.filter(
    (p) =>
      !!p.first_name &&
      !!person.first_name &&
      (samePerson(p, person) || (related.has(p.id) && canBeSame(p, person))),
  );
