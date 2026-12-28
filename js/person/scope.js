// Whom the timeline, the statistics and the map are about: the chosen people and their relatives.
import { tr } from '../i18n/i18n.js';

const withAncestors = (ix, id) => [id, ...ix.ancestors(id)];
const withDescendants = (ix, id) => [id, ...ix.descendants(id)];

/** Which relatives of the chosen people count, together with them. `about`: shown after pointing at the name. */
export const SCOPES = {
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
};

function lineOf(ix, id) {
  const younger = withDescendants(ix, id);
  return [...ix.ancestors(id), ...younger, ...younger.flatMap((x) => ix.partners(x))];
}

function relativesOf(ix, id) {
  return withAncestors(ix, id).flatMap((ancestor) => withDescendants(ix, ancestor));
}

export const scopeOf = (ix, ids, scope) => new Set(ids.flatMap((id) => SCOPES[scope].of(ix, id)));

/** With nobody chosen, everyone counts. */
export const peopleIn = (ix, chosen, scope) =>
  chosen.length ? scopeOf(ix, chosen, scope) : new Set(ix.byId.keys());
