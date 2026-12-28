// Which couples to collapse or expand. Works on a finished layout and returns couple keys.
import { hasPerson } from './places.js';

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

/**
 * All collapsed couples, so that expanding gives everyone one more generation. Those whose children already stand
 * elsewhere, with the family of the other parent, wait until nothing else is left.
 */
export function nextClosed({ nodes }) {
  const drawn = new Set(nodes.flatMap((n) => n.rows.map((row) => row.id)));
  const closed = nodes.flatMap((n) => n.folds.filter((fold) => !fold.open));
  const hiding = closed.filter((fold) => fold.kids.some((kid) => !drawn.has(kid)));
  return (hiding.length ? hiding : closed).map((fold) => fold.key);
}

/** The collapsed couples of these people. */
export const closedOf = ({ nodes }, ids) =>
  foldKeys(
    nodes.filter((n) => ids.some((id) => hasPerson(id)(n))),
    false,
  );
