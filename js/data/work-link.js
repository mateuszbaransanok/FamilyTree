import { buildIndex } from '../family/family-index.js';
import { extraBiological } from '../family/kinds.js';
import { coupleLink, pairKey, parentKey } from '../family/links.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { equal, fillFrom } from './fields.js';
import { PLAIN_IDENTITY, isKnown, matchPeople, samePerson, surnameOf } from './match.js';
import { MAX_TEXT, cleanPerson, joinNotes, numberOf } from './tree-format.js';

// ---- Two entries in one file ----
function mergedPerson(kept, gone) {
  const next = { ...kept };
  fillFrom(next, kept, gone);
  next.bio = joinNotes(kept.bio, gone.bio);
  if (next.bio.length > Math.max(MAX_TEXT, kept.bio.length, gone.bio.length))
    throw new Error(tr`The joined notes are too long. Shorten one of them first.`);
  return cleanPerson(next);
}

/** When both people had the same relationship, one remains: that of the entry that stays. */
function moveLinks(links, [from, to], [a, b], keyOf) {
  const isMoved = (l) => l[a] === from || l[b] === from;
  const rename = (id) => (id === from ? to : id);
  const taken = new Set(links.filter((l) => !isMoved(l)).map((l) => keyOf(l[a], l[b])));
  return links.flatMap((l) => {
    if (!isMoved(l)) return [l];
    const moved = { ...l, [a]: rename(l[a]), [b]: rename(l[b]) };
    const key = keyOf(moved[a], moved[b]);
    if (taken.has(key)) return [];
    taken.add(key);
    return [moved];
  });
}

/** How many biological parents of this person are too many in one file. */
function extraParentsIn(tree, child) {
  const sexOf = new Map(tree.people.map(({ id, sex }) => [id, sex]));
  const biological = tree.parentChild.filter((l) => l.child_id === child && l.kind === 'biological');
  return extraBiological(biological.map((l) => sexOf.get(l.parent_id)));
}

/** The entry with the higher number stays, so the older one goes, with the data of the card it was joined in. Returns its ID. */
function keepNewer(tree, id, other) {
  if (numberOf(id) > numberOf(other)) return id;
  const rename = (x) => (x === id ? other : x);
  tree.people = tree.people.map((p) => ({ ...p, id: rename(p.id) }));
  tree.parentChild = tree.parentChild.map((l) => ({
    ...l,
    parent_id: rename(l.parent_id),
    child_id: rename(l.child_id),
  }));
  tree.partnerships = tree.partnerships.map((l) => coupleLink(rename(l.a_id), rename(l.b_id), l.kind));
  tree.accounts = tree.accounts.map((a) => ({ ...a, person: rename(a.person) }));
  return other;
}

/** Returns the ID of the entry that stays. */
function mergeRows(work, i, kept, gone) {
  const tree = work.edit(i);
  const extraBefore = Math.max(...[kept, gone].map(({ id }) => extraParentsIn(tree, id)));
  const ids = [gone.id, kept.id];
  const rename = (id) => (id === gone.id ? kept.id : id);
  const merged = mergedPerson(kept, gone);
  tree.people = tree.people.filter((p) => p.id !== gone.id).map((p) => (p.id === kept.id ? merged : p));
  tree.parentChild = moveLinks(tree.parentChild, ids, ['parent_id', 'child_id'], parentKey);
  tree.partnerships = moveLinks(tree.partnerships, ids, ['a_id', 'b_id'], pairKey).map((l) =>
    coupleLink(l.a_id, l.b_id, l.kind),
  );
  if (extraParentsIn(tree, kept.id) > extraBefore)
    throw new Error(
      tr`After joining, this person would have two biological mothers or two biological fathers. If the parents are also entered twice, join them first.`,
    );
  const keptHasAccount = tree.accounts.some((a) => a.person === kept.id);
  tree.accounts = tree.accounts
    .filter((a) => !keptHasAccount || a.person !== gone.id)
    .map((a) => ({ ...a, person: rename(a.person) }));
  const id = keepNewer(tree, kept.id, gone.id);
  work.sync();
  return id;
}

// ---- Conditions for linking ----
function checkRelation(work, a, b) {
  const ix = buildIndex(work.merged);
  if (a.id === b.id) throw new Error(tr`This is already one person.`);
  if (
    ix.descendants(a.id).has(b.id) ||
    ix.descendants(b.id).has(a.id) ||
    work.merged.partnerships.some((l) => pairKey(l.a_id, l.b_id) === pairKey(a.id, b.id))
  )
    throw new Error(
      tr`These people are an ancestor and a descendant or a couple in the tree, so they cannot be one person. If that relation is wrong, remove it first while editing.`,
    );
}

function checkEditable(work, shared, rows) {
  const locked = shared.find((i) => !work.files[i].canEdit);
  if (locked !== undefined)
    throw new Error(
      tr`Both entries are in the file “${work.files[locked].name}”, which you can only view. Ask its owner to join them.`,
    );
  if (!rows.some(({ i }) => work.files[i].canEdit)) work.edit(rows[0].i); // says that the file is view-only
}

/** Files keep nothing about linking, so from now on the address, the data or a relative has to tell that this is one person. */
function checkMatch(work, rows, data) {
  if (rows.length < 2) return;
  if (matchPeople(work.files).some((group) => rows.every(({ id }) => group.includes(id)))) return;
  if (!isKnown(data))
    throw new Error(
      tr`Enter the first name, surname, and at least the year of birth or death. Without them the site cannot recognise this person.`,
    );
  const different = rows.find(({ i, id }) => !samePerson(work.copy(i, id), data));
  throw new Error(
    different
      ? tr`The file “${work.files[different.i].name}” keeps different data, so the entries will not be joined. Enter the same data it has.`
      : tr`One of the files has someone else with the same data, so the site cannot tell who is meant. Join those two entries first.`,
  );
}

function identityPatch(copy, data) {
  const patch = {};
  for (const field of PLAIN_IDENTITY)
    if (data[field] && !equal(copy[field], data[field])) patch[field] = data[field];
  const surnameField = data.birth_name ? 'birth_name' : 'last_name';
  if (surnameOf(copy) !== surnameOf(data) && data[surnameField]) patch[surnameField] = data[surnameField];
  return patch;
}

/** Links two entries of the same person: merges the rows within one file, and aligns the identifying data (`data`) across the files `fileIds`. */
export function linkPeople(work, firstId, secondId, data, fileIds) {
  const [a, b] = [firstId, secondId].map((id) => work.person(id));
  const chosen = fileIds.map((id) => work.fileIndex(id));
  const shared = a.sources.filter((i) => b.sources.includes(i));
  const sources = unique([...a.sources, ...b.sources]);
  checkRelation(work, a, b);
  const rows = sources.map((i) => ({ i, id: (work.copy(i, a.id) || work.copy(i, b.id)).id }));
  checkEditable(work, shared, rows);
  const pairs = shared.map((i) => [i, work.copy(i, a.id), work.copy(i, b.id)]);
  for (const [i, kept, gone] of pairs) rows.find((row) => row.i === i).id = mergeRows(work, i, kept, gone);
  for (const { i, id } of rows) {
    const patch = identityPatch(work.copy(i, id), data);
    if (chosen.includes(i) && Object.keys(patch).length) work.patch(i, id, patch);
  }
  checkMatch(work, rows, data);
  work.same.push(rows.map((row) => row.id));
  work.sync();
  return work.canon(rows[0].id);
}
