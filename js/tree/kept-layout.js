import { isDead } from '../family/names.js';

/**
 * Everything in the family that decides where people stand: who is tied to whom, in what order, their sex and dates of birth.
 * While this text stays the same, so does the chart, e.g. after a corrected note. A name counts only when it changes an order.
 */
export const familyShape = (ix) =>
  JSON.stringify(
    [...ix.byId].map(([id, p]) => [
      id,
      p.sex,
      p.birth_date,
      isDead(p),
      ix.parents(id).map((parent) => [parent, ix.parentKind(parent, id)]),
      ix.children(id),
      ix.mates(id).map((mate) => [mate, ix.kind(id, mate)]),
      ix.siblings(id),
    ]),
  );

/** Returns a function that gives the layout for the screen. The last one stays as long as nothing that decides about it has changed, because finding a new one takes long. */
export function keptLayout(tree) {
  let [family, shape, last] = [null, '', null];
  return () => {
    const { ix, view, mode, scope, group, range } = tree;
    if (family !== ix) [family, shape] = [ix, familyShape(ix)];
    tree.screen ??= view.ratio;
    const key = String([mode, tree.screen, scope, scope && group, range.from, range.to, shape]);
    if (last?.key !== key) last = { key, layout: tree.layoutWith({ isLinesLater: true }) };
    return last.layout;
  };
}
