// Who is joined by lines on the timeline. A `net` names all the lines of one couple.
import { groupBy } from '../lib/collections.js';

const netOf = (ids) => [...ids].sort().join(' ');

/** Parents who raise a child together share a line. A step-parent has their own, paler one. */
function parentGroups(ix, child) {
  const parents = ix.parents(child);
  const isStep = (id) => ix.parentKind(id, child) === 'step';
  const together = groupBy(
    parents.filter((id) => !isStep(id)),
    (id) => ix.parentKind(id, child),
  );
  return [
    ...[...together.values()].map((ids) => ({ ids: ids.slice(0, 2) })),
    ...parents.filter(isStep).map((id) => ({ ids: [id], isStep: true })),
  ];
}

/** [{ net, ids }]. `of`: whom to count, by default also parents of the same child with no relationship. */
export function couplesOf(ix, of = ix.mates) {
  const couples = new Map();
  for (const id of ix.byId.keys())
    for (const partner of of(id)) couples.set(netOf([id, partner]), [id, partner]);
  return [...couples].map(([net, ids]) => ({ net, ids }));
}

/** [{ net, ids, isStep, kids: [{ id, entry }] }], where `entry` tells apart several lines to one child. */
export function familiesOf(ix) {
  const families = new Map();
  for (const id of ix.byId.keys())
    parentGroups(ix, id).forEach(({ ids, isStep }, entry) => {
      const net = netOf(ids) + (isStep ? ' step' : '');
      if (!families.has(net)) families.set(net, { net, ids, isStep, kids: [] });
      families.get(net).kids.push({ id, entry });
    });
  return [...families.values()];
}
