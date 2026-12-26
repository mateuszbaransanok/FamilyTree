// Which couples to collapse or expand. Works on a finished layout and returns couple keys.
const foldKeys = (nodes, isOpen) =>
  nodes.flatMap((n) => n.folds.filter((f) => f.open === isOpen).map((f) => f.key));

/** Couples whose collapsing hides the last visible generation. */
export function lastOpen({ nodes }) {
  const last = Math.max(...nodes.map((n) => n.depth));
  return foldKeys(
    nodes.filter((n) => n.depth === last - 1),
    true,
  );
}

/** Couples whose expanding reveals the next generation: the youngest ones that hide something. */
export function nextClosed({ nodes }) {
  const closed = nodes.filter((n) => n.folds.some((f) => !f.open));
  const youngest = Math.max(...closed.map((n) => n.depth));
  return foldKeys(
    closed.filter((n) => n.depth === youngest),
    false,
  );
}

/** "One at a time": what to collapse so that each level, across all trees, keeps at most one open couple. */
export function otherBranches({ nodes }, node, key) {
  const parentOf = new Map(nodes.flatMap((n) => n.kids.map((kid) => [kid, n])));
  const kept = new Set([key]);
  let kid = node;
  let parent = parentOf.get(kid);
  while (parent) {
    const { id } = kid;
    kept.add(parent.folds.find((f) => f.kids.includes(id)).key);
    kid = parent;
    parent = parentOf.get(kid);
  }
  return foldKeys(nodes, true).filter((k) => !kept.has(k));
}
