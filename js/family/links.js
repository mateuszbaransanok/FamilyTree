export const parentKey = (parent, child) => `${parent}>${child}`;
export const pairKey = (a, b) => (a < b ? `${a} ${b}` : `${b} ${a}`);
export const relationKey = (relation, id, other) => {
  if (relation === 'partner') return pairKey(id, other);
  return relation === 'parent' ? parentKey(other, id) : parentKey(id, other);
};

export const parentLink = (parent, child, kind) => ({ parent_id: parent, child_id: child, kind });
export const coupleLink = (a, b, kind) => (a < b ? { a_id: a, b_id: b, kind } : { a_id: b, b_id: a, kind });
