// Marking cards for the scope. A card in the tree has a whole couple, so they are marked together.

/** The list with all these people added, or without them when every one was already there. */
export function toggled(ids, people) {
  const others = ids.filter((id) => !people.includes(id));
  const isMarked = people.every((id) => ids.includes(id));
  return isMarked ? others : [...others, ...people];
}

/** The person clicked anywhere on their part of a card, not only on the avatar. */
export const personAt = (target) => target.closest('.tile')?.querySelector('[data-person]').dataset.person;
