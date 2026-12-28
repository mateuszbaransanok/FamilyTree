import { PARENT_KINDS, childWord, parentWord, partnerWord } from '../family/kinds.js';
import { tr } from '../i18n/i18n.js';

/** In the order of sections on the card, the same as in the tree: children at the top, parents at the bottom. */
export const RELATIONS = {
  child: { title: tr`Children`, whom: tr`child`, word: tr`child` },
  partner: { title: tr`Partners`, whom: tr`partner|to add`, word: tr`partner` },
  parent: { title: tr`Parents`, whom: tr`parent|to add`, word: tr`parent` },
};

/** A relation on the card of one person. */
export const relationId = (relation, other) => `${relation} ${other}`;
export const splitRelationId = (key) => key.split(' ');

export const relatives = (ix, id, relation) =>
  ({ parent: ix.parents, partner: ix.partners, child: ix.children })[relation](id);

export const closeRelatives = (ix, id) =>
  [ix.partners, ix.parents, ix.children, ix.siblings].flatMap((list) => list(id));

export function kindOf(ix, id, relation, other) {
  if (relation === 'partner') return ix.kind(id, other);
  return relation === 'parent' ? ix.parentKind(other, id) : ix.parentKind(id, other);
}

export function relationWord(sex, relation, kind) {
  if (relation === 'partner') return partnerWord(sex, kind);
  return relation === 'parent' ? parentWord(sex, kind) : childWord(sex, 1, kind);
}

/** Kinds from the point of view of a parent of this sex: father, adoptive father, stepfather. */
export const parentWords = (sex) =>
  Object.fromEntries(Object.keys(PARENT_KINDS).map((kind) => [kind, parentWord(sex, kind)]));

/** Entries from the list about this relationship. */
function about(list, id, relation, other) {
  const [a, b] = relation === 'parent' ? [other, id] : [id, other];
  return list.filter((diff) =>
    relation === 'partner'
      ? diff.relation === 'partner' && [diff.a, diff.b].includes(a) && [diff.a, diff.b].includes(b)
      : diff.relation === 'parent' && diff.a === a && diff.b === b,
  );
}

/** A different kind of the same relationship in a later file. */
export const kindDiffsOf = (data, id, relation, other) => about(data.kindDiffs, id, relation, other);

/** Files that have both people but not this relationship. */
export const filesWithout = (data, id, relation, other) =>
  about(data.relationGaps, id, relation, other).flatMap((gap) => gap.files);
