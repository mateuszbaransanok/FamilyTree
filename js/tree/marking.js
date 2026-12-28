// Marking people on the timeline.

/** The list with one more person, or without them when they were already there. */
export const toggled = (ids, id) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** The person whose card on the timeline this is. There the whole card can be clicked, not only the avatar. */
export const markableAt = (target) =>
  target.closest('.timeline .card')?.querySelector('[data-person]').dataset.person;
