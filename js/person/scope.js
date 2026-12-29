// The filter: whom the tree, the timeline and the windows (map, statistics, moving people) are about. It is one for all of them and has the
// chosen people and which of their relatives count: { chosen, scope }. Without a scope everyone counts.
import { tr } from '../i18n/i18n.js';

const withAncestors = (ix, id) => [id, ...ix.ancestors(id)];
const withDescendants = (ix, id) => [id, ...ix.descendants(id)];

/** Which relatives of the chosen people count, together with them. `about`: shown after pointing at the name. */
export const SCOPES = {
  chosen: {
    icon: 'person',
    name: tr`Only chosen`,
    about: tr`The chosen people alone, without relatives`,
    of: (_, id) => [id],
  },
  line: {
    icon: 'line',
    name: tr`Line`,
    about: tr`Ancestors and descendants, with their partners`,
    of: lineOf,
  },
  descendants: {
    icon: 'descendants',
    name: tr`Descendants`,
    about: tr`Children, grandchildren and all the next generations`,
    of: withDescendants,
  },
  ancestors: {
    icon: 'ancestors',
    name: tr`Ancestors`,
    about: tr`Parents, grandparents and all the earlier generations`,
    of: withAncestors,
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
};

export const EVERYONE = 'everyone';
/** The same, with everyone first. */
export const SCOPE_CHOICES = {
  [EVERYONE]: { icon: 'people', name: tr`Everyone`, about: tr`All families in the open files` },
  ...SCOPES,
};
/** Between the key of a choice and the scope of a filter. */
export const scopeFrom = (key) => (key === EVERYONE ? null : key);

const withPartners = (ix, ids) => [...ids, ...ids.flatMap((id) => ix.partners(id))];

function lineOf(ix, id) {
  return [...ix.ancestors(id), ...withPartners(ix, withDescendants(ix, id))];
}

function relativesOf(ix, id) {
  return withAncestors(ix, id).flatMap((ancestor) => withDescendants(ix, ancestor));
}

export const scopeOf = (ix, ids, scope) => new Set(ids.flatMap((id) => SCOPES[scope].of(ix, id)));

/** With nobody chosen or without a scope, everyone counts. */
export const peopleIn = (ix, chosen, scope) =>
  chosen.length && scope ? scopeOf(ix, chosen, scope) : new Set(ix.byId.keys());
