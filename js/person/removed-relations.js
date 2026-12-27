// Relations removed since the last save. They stay greyed in their place on the card, so they can be restored.
import { relationKey } from '../family/links.js';
import { unique } from '../lib/collections.js';
import { kindOf, relatives } from './relations.js';

/** `before`: { data, ix } from the beginning of editing. Returns the removed relatives: ID → kind of relation. */
export function removedSince({ before, data, ix }, id, relation) {
  const old = before?.data.canon(id);
  if (!old || !before.data.byId.has(old)) return new Map();
  const isStored = (other) => before.data.holders.has(relationKey(relation, old, other));
  const now = new Set(relatives(ix, id, relation));
  return new Map(
    relatives(before.ix, old, relation)
      .filter(isStored)
      .map((other) => [data.canon(other), kindOf(before.ix, old, relation, other)])
      .filter(([other]) => data.byId.has(other) && other !== id && !now.has(other)),
  );
}

/** Everyone in one list, where the removed ones stand after the same person as before. */
export function withRemoved({ before, data, ix }, id, relation, removed) {
  const rows = relatives(ix, id, relation);
  if (!removed.size) return rows;
  const order = unique(relatives(before.ix, before.data.canon(id), relation).map((x) => data.canon(x)));
  for (const other of removed.keys()) {
    const previous = order.slice(0, order.indexOf(other)).findLast((x) => rows.includes(x));
    rows.splice(rows.indexOf(previous) + 1, 0, other);
  }
  return rows;
}
