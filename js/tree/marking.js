// Marking cards for the scope. A card in the tree has a whole couple, so they are marked together.

/** The list with all these people added, or without them when every one was already there. */
export function toggled(ids, people) {
  const others = ids.filter((id) => !people.includes(id));
  const isMarked = people.every((id) => ids.includes(id));
  return isMarked ? others : [...others, ...people];
}

/**
 * A mark covers the whole card, so whoever joins a marked card, e.g. a partner shown by a wider scope, is marked too.
 * Returns the same list when nobody joined.
 */
export function withWholeCards(ids, nodes) {
  const joined = nodes
    .filter(({ rows }) => rows.some(({ id }) => ids.includes(id)))
    .flatMap(({ rows }) => rows.map(({ id }) => id))
    .filter((id) => !ids.includes(id));
  return joined.length ? [...ids, ...new Set(joined)] : ids;
}

/** The person clicked anywhere on their part of a card, not only on the avatar. */
export const personAt = (target) => target.closest('.tile')?.querySelector('[data-person]').dataset.person;
