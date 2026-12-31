import { buildIndex } from '../family/family-index.js';
import { COUPLE_KINDS, PARENT_KINDS } from '../family/kinds.js';
import {
  coupleLink,
  linkKey,
  pairKey,
  parentKey,
  parentLink,
  relationKey,
  renamedLink,
} from '../family/links.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';

function checkParentKind(work, ix, parent, child, kind) {
  if (!Object.hasOwn(PARENT_KINDS, kind)) throw new Error(tr`Unknown type of parent.`);
  if (kind !== 'biological') return;
  const others = ix.biological(child).filter((id) => id !== parent);
  const { sex } = ix.byId.get(parent);
  const name = fullName(ix.byId.get(child));
  if (sex && others.some((id) => ix.byId.get(id).sex === sex))
    throw new Error(
      sex === 'F'
        ? tr`${name} already has a biological mother. Choose another type of parent.`
        : tr`${name} already has a biological father. Choose another type of parent.`,
    );
  if (others.length >= 2) throw new Error(tr`${name} already has two biological parents.`);
}

/** A relationship that only view-only files hold cannot be changed. */
function checkHolders({ files }, holders) {
  if (!holders.length || holders.some((i) => files[i].canEdit)) return;
  throw new Error(
    tr`This relation is in the file “${files[holders[0]].name}”, which you can only view. Ask its owner to make this change.`,
  );
}

const mergedKey = (work, link) => linkKey(renamedLink(link, (id) => work.canon(id)));

const listOf = (tree, relation) => (relation === 'partner' ? tree.partnerships : tree.parentChild);

function addLink(work, i, relation, link) {
  const local = renamedLink(link, (id) => work.localId(i, id));
  listOf(work.edit(i), relation).push(local);
}

function changeKind(work, relation, link, skip) {
  const key = mergedKey(work, link);
  const holders = work.merged.holders.get(key) || [];
  checkHolders(work, holders);
  for (const i of holders) {
    if (skip.includes(i) || !work.files[i].canEdit) continue;
    for (const old of listOf(work.edit(i), relation)) if (mergedKey(work, old) === key) old.kind = link.kind;
  }
  work.sync();
}

function addParent(work, i, parent, child, kind = 'biological') {
  const [p, c] = [parent, child].map((id) => work.canon(id));
  if (work.merged.holders.has(parentKey(p, c))) return;
  const ix = buildIndex(work.merged);
  if (p === c || ix.descendants(c).has(p)) throw new Error(tr`A person cannot be their own ancestor.`);
  checkParentKind(work, ix, p, c, kind);
  addLink(work, i, 'parent', parentLink(p, c, kind));
  work.sync();
}

/** `skip`: files the change must not touch. */
export function setParentKind(work, parent, child, kind, skip = []) {
  const [p, c] = [parent, child].map((id) => work.canon(id));
  checkParentKind(work, buildIndex(work.merged), p, c, kind);
  changeKind(work, 'parent', parentLink(p, c, kind), skip);
}

export function setPartner(work, i, first, second, kind, skip = []) {
  if (!Object.hasOwn(COUPLE_KINDS, kind)) throw new Error(tr`Unknown type of relationship.`);
  const [a, b] = [first, second].map((id) => work.canon(id));
  if (a === b) throw new Error(tr`Choose a different person.`);
  const link = coupleLink(a, b, kind);
  if (work.merged.holders.has(pairKey(a, b))) changeKind(work, 'partner', link, skip);
  else {
    addLink(work, i, 'partner', link);
    work.sync();
  }
}

/** Also one that the tree leaves out, such as a third biological parent. */
export function removeRelation(work, relation, id, other, skip = []) {
  const key = relationKey(relation, work.canon(id), work.canon(other));
  const { holders, skipped } = work.merged;
  const leftOut = skipped.filter(({ parent, child }) => parentKey(parent, child) === key);
  for (const i of unique([...(holders.get(key) || []), ...leftOut.map(({ file }) => file)])) {
    if (skip.includes(i)) continue;
    const tree = work.edit(i);
    const isOther = (link) => mergedKey(work, link) !== key;
    if (relation === 'partner') tree.partnerships = tree.partnerships.filter(isOther);
    else tree.parentChild = tree.parentChild.filter(isOther);
  }
  work.sync();
}

/** Adds a new or existing person as a relative of `id`. `spouse`: the other parent they are a couple with, `otherKind`: what the other parent is to the child. Returns their ID. */
export function addRelative(work, i, id, relative) {
  const {
    relation,
    person,
    existing,
    other,
    spouse,
    kind,
    parentKind = 'biological',
    otherKind = parentKind === 'step' ? 'biological' : parentKind,
    children = [],
  } = relative;
  const added = existing || work.create(i, person);
  if (relation === 'child') {
    addParent(work, i, id, added, parentKind);
    if (other) addParent(work, i, other, added, otherKind);
    return added;
  }
  if (relation === 'parent') addParent(work, i, added, id, parentKind);
  else setPartner(work, i, id, added, kind);
  if (spouse) setPartner(work, i, spouse, added, kind);
  const kindForChildren = relation === 'parent' ? parentKind : 'biological';
  children.forEach((child) => addParent(work, i, added, child, kindForChildren));
  return added;
}

/** Adds to the file the relationships it lacks and that `isWanted(a, b)` lets through. */
export function copyRelations(work, i, isWanted) {
  const { parentChild, partnerships, holders } = work.merged;
  work.edit(i);
  for (const link of parentChild)
    if (
      isWanted(link.parent_id, link.child_id) &&
      !holders.get(parentKey(link.parent_id, link.child_id)).includes(i)
    )
      addLink(work, i, 'parent', link);
  for (const link of partnerships)
    if (isWanted(link.a_id, link.b_id) && !holders.get(pairKey(link.a_id, link.b_id)).includes(i))
      addLink(work, i, 'partner', link);
  work.sync();
}
