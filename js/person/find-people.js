// Finding a person already in the tree: by name, year, closest relatives or place, the most likely ones first.
import { yearOf } from '../family/dates.js';
import { byName, nameWithYears } from '../family/names.js';
import { PLACE_FIELDS } from '../data/fields.js';
import { fold, matcher } from '../lib/text.js';

/** How many years younger than the first person the other one usually is: [least, most]. */
const AGE_GAPS = { child: [12, 75], partner: [-30, 30], parent: [-75, -12] };

/** Lists show no more people than this, and say how many are left. */
export const MAX_RESULTS = 60;

const wordsOf = (query) => fold(query).split(' ').filter(Boolean);

/** The first names of the closest relatives, by which someone can be found too. */
const relativesOf = (ix, p) =>
  [...ix.parents(p.id), ...ix.partners(p.id), ...ix.children(p.id)]
    .map((id) => ix.byId.get(id).first_name)
    .join(' ');

/** Places in the data: found by them, someone is last on the list, and the list does not show why. */
const placesOf = (p) => PLACE_FIELDS.map((field) => p[field] || '').join(' ');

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

/**
 * Names that start with the typed words go first, then other matches of the name, then of the birth surname, then matches by relatives, and last by places.
 * `isByName`: only the name and years count.
 */
export function findPeople(ix, people, query, { isByName = false } = {}) {
  const words = wordsOf(query);
  if (!words.length) return people;
  const matches = matcher(query);
  const rankOf = (p) => {
    const name = nameWithYears(p);
    if (matches(name)) {
      const parts = fold(name).split(/[ (]/);
      return words.every((word) => parts.some((part) => part.startsWith(word))) ? 0 : 1;
    }
    const names = `${name} ${p.birth_name}`;
    if (matches(names)) return 2;
    if (isByName) return 5;
    const known = `${names} ${relativesOf(ix, p)}`;
    if (matches(known)) return 3;
    return matches(`${known} ${placesOf(p)}`) ? 4 : 5;
  };
  return people
    .map((p) => ({ p, rank: rankOf(p) }))
    .filter(({ rank }) => rank < 5)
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
