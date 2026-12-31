import { PARENT_KINDS, childWord, parentWord, partnerWord } from '../family/kinds.js';
import { relationKey } from '../family/links.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';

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

const ALREADY = {
  parent: (ix, id) => [...ix.parents(id), ...ix.descendants(id)],
  partner: (ix, id) => ix.partners(id),
  child: (ix, id) => [...ix.children(id), ...ix.ancestors(id)],
};
/**
 * Who cannot become this `relation` of the person: they themself, those already in this very relation, and those who would
 * become their own ancestors. Any other relative can, so a father can be a partner of his daughter.
 */
export const cannotBe = (ix, id, relation) => [id, ...ALREADY[relation](ix, id)];

/** Children to tick at the start as also having the person being added as a parent. Only a biological parent they share tells that much: an adopted child has other parents than the siblings, and a new partner need not be a parent of earlier children. */
export const likelyShared = (ix, id, relation, children) =>
  relation === 'parent'
    ? children.filter((child) => ix.biological(child).some((parent) => ix.biological(id).includes(parent)))
    : [];

export const closeRelatives = (ix, id) =>
  [ix.mates, ix.parents, ix.children, ix.siblings].flatMap((list) => list(id));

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

/** Files that have this relationship. */
export const holdersOf = (data, id, relation, other) =>
  data.holders.get(relationKey(relation, id, other)) ?? [];

/** Relatives whom the files give but the tree leaves out, such as a third biological parent: [{ other, kind, files }]. */
export function skippedRelatives({ data, ix }, id, relation) {
  const [mine, theirs] = relation === 'parent' ? ['child', 'parent'] : ['parent', 'child'];
  const known = new Set(relatives(ix, id, relation));
  const own =
    relation === 'partner' ? [] : data.skipped.filter((s) => s[mine] === id && !known.has(s[theirs]));
  return [...groupBy(own, (s) => s[theirs])].map(([other, list]) => ({
    other,
    kind: list[0].kind,
    files: list.map(({ file }) => file),
  }));
}

/** Files that have both people but not this relationship. */
export const filesWithout = (data, id, relation, other) =>
  about(data.relationGaps, id, relation, other).flatMap((gap) => gap.files);

/** The parent already in the tree, when a second one is being added. */
export function firstParent({ ix }, anchor, relation) {
  const known = relation === 'parent' ? ix.biological(anchor.id) : [];
  return known.length === 1 ? ix.byId.get(known[0]) : null;
}

/** Children with one parent who could also have the new person as a parent. */
export function sharedChildren({ ix }, anchor, relation) {
  const candidates = { parent: ix.siblings, partner: ix.children }[relation]?.(anchor.id) || [];
  return candidates.filter((id) => ix.biological(id).length === 1);
}

/** The current partner first. */
export const otherParents = ({ ix }, anchor) =>
  ix
    .mates(anchor.id)
    .reverse()
    .map((id) => [id, fullName(ix.byId.get(id))]);
