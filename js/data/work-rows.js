// Several entries of one person in one file. The tree shows one person anyway, and the extra rows go once nothing in them differs.
import { extraBiological } from '../family/kinds.js';
import { coupleLink, linkKey, pairKey, parentKey, renamedLink } from '../family/links.js';
import { groupBy, unique } from '../lib/collections.js';
import { FIELD_NAMES, fillFrom, isUnknown, valueOf } from './fields.js';
import { cleanPerson, numberOf } from './tree-format.js';

/** When both entries had the same relationship, one remains. */
function moveLinks(links, idOf, [a, b], keyOf) {
  const moved = links.map((link) => ({ ...link, [a]: idOf(link[a]), [b]: idOf(link[b]) }));
  return [...groupBy(moved, (link) => keyOf(link[a], link[b])).values()].map(([first]) => first);
}

/** How many biological parents of this person are too many in one file. */
function extraParentsIn(tree, isChild) {
  const sexOf = new Map(tree.people.map(({ id, sex }) => [id, sex]));
  const biological = tree.parentChild.filter((l) => isChild(l.child_id) && l.kind === 'biological');
  return extraBiological(unique(biological.map((l) => l.parent_id)).map((id) => sexOf.get(id)));
}

const isOneValue = (values) => unique(values.filter(Boolean)).length <= 1;

/** Nothing in these rows contradicts: neither the data, nor the address, nor the relationships. */
function areSettled(work, i, ids) {
  const { tree } = work.files[i];
  const rows = tree.people.filter(({ id }) => ids.includes(id));
  const known = (field) => rows.filter((row) => !isUnknown(row, field)).map((row) => valueOf(row, field));
  if (!FIELD_NAMES.every((field) => unique(known(field)).length <= 1)) return false;
  if (!isOneValue(tree.accounts.filter((a) => ids.includes(a.person)).map((a) => a.email))) return false;
  const links = [...tree.parentChild, ...tree.partnerships].map((link) =>
    renamedLink(link, (id) => work.canon(id)),
  );
  const own = links.filter((link) => Object.values(link).includes(work.canon(ids[0])));
  if (![...groupBy(own, linkKey).values()].every((list) => isOneValue(list.map((link) => link.kind))))
    return false;
  const before = Math.max(...ids.map((id) => extraParentsIn(tree, (child) => child === id)));
  return extraParentsIn(tree, (child) => ids.includes(child)) <= before;
}

/** The newest row stays, with everything the older ones know, and their relationships move to it. */
function mergeRows(work, i, ids) {
  const tree = work.edit(i);
  const [kept, ...gone] = [...ids].sort((a, b) => (numberOf(b) ?? 0) - (numberOf(a) ?? 0));
  const rowOf = (id) => tree.people.find((p) => p.id === id);
  const card = { ...rowOf(kept) };
  gone.forEach((id) => fillFrom(card, card, rowOf(id)));
  const idOf = (id) => (gone.includes(id) ? kept : id);
  tree.people = tree.people
    .filter(({ id }) => !gone.includes(id))
    .map((p) => (p.id === kept ? cleanPerson(card) : p));
  tree.parentChild = moveLinks(tree.parentChild, idOf, ['parent_id', 'child_id'], parentKey);
  tree.partnerships = moveLinks(tree.partnerships, idOf, ['a_id', 'b_id'], pairKey).map((l) =>
    coupleLink(l.a_id, l.b_id, l.kind),
  );
  const accounts = tree.accounts.map((a) => ({ ...a, person: idOf(a.person) }));
  tree.accounts = [...groupBy(accounts, (a) => `${a.email} ${a.person}`).values()].map(([first]) => first);
  work.sync();
}

/** Someone just added who turned out to be in the tree: what they lack comes from their other entries, so only real differences are left. */
function fillNew(work, { id, file }) {
  const i = work.fileIndex(file);
  const isNew = (p) => p.id === id;
  const tree = work.edit(i);
  const row = tree.people.find(isNew);
  const others = work.copiesOf(id).filter(({ copy }) => !isNew(copy));
  if (!row || !others.length) return;
  const card = { ...row };
  others.forEach(({ copy }) => fillFrom(card, card, copy));
  tree.people = tree.people.map((p) => (isNew(p) ? cleanPerson(card) : p));
  work.sync();
}

/** At the end of a change. `ids`: the people it was about. */
export function tidyRows(work, ids) {
  work.rematch();
  work.created.filter(({ source }) => !source).forEach((entry) => fillNew(work, entry));
  for (const id of unique(ids.map((x) => work.canon(x))).filter((x) => work.has(x)))
    for (const i of work.person(id).sources) {
      const rows = work.merged.rows[i].get(work.canon(id));
      if (rows.length > 1 && work.touched.has(i) && areSettled(work, i, rows)) mergeRows(work, i, rows);
    }
}
