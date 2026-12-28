export const parentKey = (parent, child) => `${parent}>${child}`;
export const pairKey = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);
export const relationKey = (relation, id, other) => {
  if (relation === 'partner') return pairKey(id, other);
  return relation === 'parent' ? parentKey(other, id) : parentKey(id, other);
};

export const parentLink = (parent, child, kind) => ({ parent_id: parent, child_id: child, kind });
export const coupleLink = (a, b, kind) => (a < b ? { a_id: a, b_id: b, kind } : { a_id: b, b_id: a, kind });

const isParentLink = (link) => 'parent_id' in link;
export const linkEnds = (link) =>
  isParentLink(link) ? [link.parent_id, link.child_id] : [link.a_id, link.b_id];
export const linkKey = (link) => (isParentLink(link) ? parentKey : pairKey)(...linkEnds(link));
/** The same relationship under other IDs of the people. */
export const renamedLink = (link, idOf) =>
  (isParentLink(link) ? parentLink : coupleLink)(...linkEnds(link).map((id) => idOf(id)), link.kind);
