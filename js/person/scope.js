// Whom the statistics and the map are about: the chosen people and their relatives.
import { tr } from '../i18n/i18n.js';
import { linesOf } from '../tree/generations.js';

const withAncestors = (ix, id) => [id, ...ix.ancestors(id)];
const withDescendants = (ix, id) => [id, ...ix.descendants(id)];

/** Which relatives of the chosen people count, together with them. `about`: shown after pointing at the name. */
export const SCOPES = {
  line: {
    name: tr`Line`,
    about: tr`Ancestors and descendants together, with the partners of the chosen person and of the descendants, like “Compact” on the timeline`,
    of: (ix, id) => [...linesOf(ix, [id])],
  },
  descendants: {
    name: tr`Descendants`,
    about: tr`The chosen person, their children, grandchildren and all the next generations`,
    of: withDescendants,
  },
  ancestors: {
    name: tr`Ancestors`,
    about: tr`The chosen person, their parents, grandparents and all the earlier generations`,
    of: withAncestors,
  },
  relatives: {
    name: tr`Relatives`,
    about: tr`The chosen person and the whole kin: ancestors, descendants, siblings, cousins, but no partners from other families`,
    of: relativesOf,
  },
};

function relativesOf(ix, id) {
  return withAncestors(ix, id).flatMap((ancestor) => withDescendants(ix, ancestor));
}

export const scopeOf = (ix, ids, scope) => new Set(ids.flatMap((id) => SCOPES[scope].of(ix, id)));

/** With nobody chosen, everyone counts. */
export const peopleIn = (ix, chosen, scope) =>
  chosen.length ? scopeOf(ix, chosen, scope) : new Set(ix.byId.keys());
