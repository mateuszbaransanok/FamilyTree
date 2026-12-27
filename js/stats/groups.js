// The groups that the statistics compare.
import { yearOf } from '../family/dates.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';
import { fold } from '../lib/text.js';
import { scopeOf } from '../person/scope.js';
import { generations } from '../tree/generations.js';
import { birthYears } from '../tree/timeline-years.js';

const MAX_FAMILIES = 8;
const NO_BREAK = '\u2060'; // keeps the years in one line

// ---- Groups ----
const nameOf = (ix, id) => fullName(ix.byId.get(id));
const toGroups = (ids, keyOf, nameOfKey) =>
  [...groupBy([...ids], keyOf)]
    .filter(([key]) => key !== null)
    .map(([key, list]) => ({ key, name: nameOfKey(key), ids: new Set(list) }));

function bySexes(ix, ids) {
  const names = { F: tr`Women`, M: tr`Men` };
  return toGroups(
    ids,
    (id) => ix.byId.get(id).sex || null,
    (sex) => names[sex],
  ).sort((a, b) => (a.key < b.key ? -1 : 1));
}

/** The oldest is number 1. The years of birth tell which generation it is, without choosing anybody to count from. */
function byGenerations(ix, ids) {
  const numbers = generations(ix, birthYears(ix));
  const oldest = Math.min(...[...ids].map((id) => numbers.get(id)));
  return toGroups(
    ids,
    (id) => numbers.get(id) - oldest + 1,
    (number) => tr`Generation ${number}`,
  )
    .map((group) => ({ ...group, name: group.name + yearsOfBirth(ix, group.ids) }))
    .sort((a, b) => a.key - b.key);
}

function yearsOfBirth(ix, ids) {
  const years = [...ids].map((id) => yearOf(ix.byId.get(id).birth_date)).filter(Boolean);
  if (!years.length) return '';
  const [from, to] = [Math.min(...years), Math.max(...years)];
  return from === to ? ` (${from})` : ` (${from}${NO_BREAK}–${NO_BREAK}${to})`;
}

/** The same family for a man and a woman: Zamojski and Zamojska. */
const familyKey = (surname) => fold(surname).replace(/(s|c|dz)ka\b/g, '$1ki');

/** The surname a person was born with, or null when only the one after a marriage is known. */
function birthSurname(ix, id) {
  const p = ix.byId.get(id);
  if (p.birth_name) return p.birth_name;
  return p.sex === 'F' && ix.partners(id).length ? null : p.last_name || null;
}

function byFamilies(ix, ids) {
  const surnames = new Map([...ids].map((id) => [id, birthSurname(ix, id)]));
  const nameOfFamily = new Map();
  for (const [id, surname] of surnames)
    if (surname && (ix.byId.get(id).sex === 'M' || !nameOfFamily.has(familyKey(surname))))
      nameOfFamily.set(familyKey(surname), surname);
  return toGroups(
    ids,
    (id) => surnames.get(id) && familyKey(surnames.get(id)),
    (key) => nameOfFamily.get(key),
  )
    .sort((a, b) => b.ids.size - a.ids.size)
    .slice(0, MAX_FAMILIES);
}

/** The relatives of each chosen person. The same person can be in several groups. */
const byChosen = (ix, ids, { chosen, scope }) =>
  chosen.map((id) => ({ key: id, name: nameOf(ix, id), ids: scopeOf(ix, [id], scope) }));

export const COMPARISONS = {
  none: { name: tr`All together`, about: tr`Everyone counted together, without comparing` },
  sex: { name: tr`Sex`, about: tr`Women next to men`, of: bySexes },
  generation: {
    name: tr`Generations`,
    about: tr`From the oldest generation to the youngest, with the years of birth`,
    of: byGenerations,
  },
  family: {
    name: tr`Families`,
    about: tr`People with the same birth surname, the largest families first`,
    of: byFamilies,
  },
  chosen: {
    name: tr`People`,
    about: tr`The chosen people next to one another, each with their own descendants, ancestors or relatives`,
    of: byChosen,
    isPossible: ({ chosen }) => chosen.length > 1,
  },
};

export const isPossible = (key, choice) => COMPARISONS[key].isPossible?.(choice) ?? true;

/** `choice`: { chosen, scope, compare }. Null when nothing is compared. */
export function groupsFor(ix, ids, choice) {
  if (choice.compare === 'none' || !isPossible(choice.compare, choice)) return null;
  return COMPARISONS[choice.compare].of(ix, ids, choice);
}

/** Everyone divided into the compared groups: [{ name, people }], with those who are in none of them at the end. */
export function peopleByGroup(ids, groups, compare) {
  const isGrouped = (id) => groups.some((group) => group.ids.has(id));
  const others = [...ids].filter((id) => !isGrouped(id));
  const rows = groups.map((group) => ({ name: group.name, people: [...group.ids] }));
  if (!others.length) return rows;
  return [...rows, { name: compare === 'sex' ? tr`Sex not given` : tr`Others`, people: others }];
}
