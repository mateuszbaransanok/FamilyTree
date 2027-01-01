// The filter: whom the tree, the timeline and the windows (map, statistics, picture, moving people) are about. It is one for all of them: the
// chosen people, which of their relatives count, and from which generation to which one: { chosen, scope, range }. Without a scope everyone counts.
// A scope is the same everywhere. Only the chart also shows the chosen people, whom some scopes leave out.
import { walker } from '../family/family-index.js';
import { tr } from '../i18n/i18n.js';
import { ALL, isWithin, onlyPeople, rangeOnScale } from '../tree/generations.js';
import { generationsOf } from '../tree/lineage-cards.js';
import { RELATIONS, relatives } from './relations.js';

const withAncestors = (ix, id) => [id, ...ix.ancestors(id)];
const withDescendants = (ix, id) => [id, ...ix.descendants(id)];

/** Which relatives of the chosen people count, together with them. `about`: shown after pointing at the name. */
const SCOPES = {
  chosen: {
    icon: 'person',
    name: tr`Only chosen`,
    about: tr`The chosen people alone, without relatives`,
    of: (_, id) => [id],
  },
  closest: {
    icon: 'closest',
    name: tr`Closest`,
    about: tr`Children, partners and parents, as on the card`,
    of: closestOf,
  },
  line: {
    icon: 'line',
    name: tr`Line`,
    about: tr`Ancestors and descendants, with their partners`,
    of: lineOf,
  },
  branch: {
    icon: 'branch',
    name: tr`Branch`,
    about: tr`Descendants with their partners`,
    of: branchOf,
  },
  descendants: {
    icon: 'descendants',
    name: tr`Descendants`,
    about: tr`Children, grandchildren and all the next generations`,
    of: (ix, id) => [...ix.descendants(id)],
  },
  ancestors: {
    icon: 'ancestors',
    name: tr`Ancestors`,
    about: tr`Parents, grandparents and all the earlier generations`,
    of: (ix, id) => [...ix.ancestors(id)],
  },
  relatives: {
    icon: 'relatives',
    name: tr`Relatives`,
    about: tr`The whole kin, also siblings and cousins, but no partners from other families`,
    of: relativesOf,
  },
  family: {
    icon: 'heart',
    name: tr`Family`,
    about: tr`Relatives and their partners, but without the partners’ own families`,
    of: (ix, id) => withPartners(ix, relativesOf(ix, id)),
  },
  origin: {
    icon: 'home',
    name: tr`Family of origin`,
    about: tr`Parents, siblings and further relatives with their partners, without the person, their partners and children`,
    of: originOf,
  },
};

export const EVERYONE = 'everyone';
/** The same, with everyone first. */
export const SCOPE_CHOICES = {
  [EVERYONE]: { icon: 'everyone', name: tr`Everyone`, about: tr`All families in the open files` },
  ...SCOPES,
};
/** Between the key of a choice and the scope of a filter. */
export const scopeFrom = (key) => (key === EVERYONE ? null : key);

/** Also those who only have a child together, so that the child keeps both parents. */
const withPartners = (ix, ids) => [...ids, ...ids.flatMap((id) => ix.mates(id))];

/** The people on the card of this person. */
function closestOf(ix, id) {
  return [id, ...Object.keys(RELATIONS).flatMap((relation) => relatives(ix, id, relation)), ...ix.mates(id)];
}

function branchOf(ix, id) {
  return withPartners(ix, withDescendants(ix, id));
}

function lineOf(ix, id) {
  return [...ix.ancestors(id), ...branchOf(ix, id)];
}

function relativesOf(ix, id) {
  return withAncestors(ix, id).flatMap((ancestor) => withDescendants(ix, ancestor));
}

/** The family the person comes from, as a wife's own family. */
function originOf(ix, id) {
  const own = new Set([id, ...ix.descendants(id), ...ix.mates(id)]);
  const kin = relativesOf(ix, id).filter((relative) => !own.has(relative));
  return withPartners(ix, kin).filter((relative) => !own.has(relative));
}

export const scopeOf = (ix, ids, scope) => new Set(ids.flatMap((id) => SCOPES[scope].of(ix, id)));

/** With nobody chosen or without a scope, everyone counts. */
const peopleInScope = (ix, { chosen, scope }) =>
  chosen.length && scope ? scopeOf(ix, chosen, scope) : new Set(ix.byId.keys());

/** The generations of some people, in order. */
function levelsOfPeople(ix, ids) {
  const numbers = generationsOf(ix);
  return [...new Set([...ids].map((id) => numbers.get(id)))].sort((a, b) => a - b);
}

/** The family without the hidden generations and their relations. */
function withinGenerations(ix, range) {
  const numbers = generationsOf(ix);
  const part = onlyPeople(ix, (id) => isWithin(range, numbers.get(id)));
  return { ...part, ancestors: walker(part.parents), descendants: walker(part.children) };
}

/**
 * The relatives of one person in the chosen generations, without those related only through a hidden one: without the grandparents there are
 * no cousins.
 */
export function relativesIn(ix, id, { scope, range = ALL }) {
  if (range.from === -Infinity && range.to === Infinity) return scopeOf(ix, [id], scope);
  const part = withinGenerations(ix, range);
  return new Set([...scopeOf(part, [id], scope)].filter((relative) => part.byId.has(relative)));
}

/** The range with the generations of the chosen people, which cannot be hidden. */
export function rangeWith(ix, chosen, range) {
  const own = levelsOfPeople(ix, chosen);
  return { from: Math.min(range.from, ...own), to: Math.max(range.to, ...own) };
}

/**
 * Everyone the filter leaves. It never leaves nobody: then the relations through hidden generations count, or else the hidden generations too.
 * `isShown`: for the chart, which shows the chosen people too.
 */
export function peopleIn(ix, filter, { isShown = false } = {}) {
  const { chosen, scope, range = ALL } = filter;
  const shown = (ids) => (isShown ? new Set([...chosen, ...ids]) : ids);
  if (chosen.length && scope) {
    const related = new Set(chosen.flatMap((id) => [...relativesIn(ix, id, filter)]));
    if (related.size) return shown(related);
  }
  const inScope = peopleInScope(ix, filter);
  const numbers = generationsOf(ix);
  const ids = [...inScope].filter((id) => isWithin(range, numbers.get(id)));
  return shown(ids.length ? new Set(ids) : inScope);
}

/**
 * The generations in the scope and the range chosen from them, for the slider. Those cut off count too, so that they can be brought back.
 * `kept`: the first and the last one with a chosen person, where the handles stop, or null.
 */
export function generationScale(ix, filter) {
  const levels = levelsOfPeople(ix, [...filter.chosen, ...peopleInScope(ix, filter)]);
  const own = levelsOfPeople(ix, filter.chosen).map((level) => levels.indexOf(level));
  const scale = rangeOnScale(levels, generationsOf(ix), filter.range ?? ALL);
  return { ...scale, kept: own.length ? { from: own[0], to: own.at(-1) } : null };
}
