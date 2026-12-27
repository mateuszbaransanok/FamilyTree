// A person can stand in several places at once, e.g. with their own parents and with their partner's.
export const hasPerson = (id) => (node) => node.rows.some((row) => row.id === id);

/** The card with this person after the one with the key `last`, from left to right and then from the first again. */
export function nextPlace(nodes, id, last) {
  const places = nodes.filter(hasPerson(id)).sort((a, b) => a.x - b.x || a.y - b.y);
  return places[(places.findIndex((node) => node.key === last) + 1) % places.length];
}

/** The path from one of the roots to a person or their partner. */
export function pathTo(ix, roots, id) {
  const goals = new Set([id, ...ix.partners(id)]);
  const cameFrom = new Map(roots.map((root) => [root, null]));
  for (const x of cameFrom.keys()) {
    if (goals.has(x)) {
      const path = [];
      for (let y = x; y; y = cameFrom.get(y)) path.unshift(y);
      return path;
    }
    for (const child of ix.children(x)) if (!cameFrom.has(child)) cameFrom.set(child, x);
  }
  return [];
}
