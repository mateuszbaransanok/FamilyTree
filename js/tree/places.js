// A person can stand in several places at once, e.g. with their own parents and with their partner's.
export const hasPerson = (id) => (node) => node.rows.some((row) => row.id === id);

/** The card with this person after the one with the key `last`, from left to right and then from the first again. */
export function nextPlace(nodes, id, last) {
  const places = nodes.filter(hasPerson(id)).sort((a, b) => a.x - b.x || a.y - b.y);
  return places[(places.findIndex((node) => node.key === last) + 1) % places.length];
}
