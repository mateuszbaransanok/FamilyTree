import { buildIndex } from '../family/family-index.js';
import { coupleLink, pairKey, parentKey } from '../family/links.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { FIELD_NAMES, copyField, equal, lacks, valueOf } from './fields.js';
import { isKnown, matchPeople, samePerson, surnameOf } from './match.js';
import { MAX_TEXT, cleanPerson, joinNotes } from './tree-format.js';

// ---- Two entries in one file ----
function mergedPerson(kept, gone) {
  const next = { ...kept, bio: joinNotes(kept.bio, gone.bio) };
  for (const field of FIELD_NAMES) {
    const other = valueOf(gone, field);
    if (field !== 'bio' && other && lacks(field, other, valueOf(kept, field))) copyField(next, gone, field);
  }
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

function mergeRows(work, i, kept, gone) {
  const tree = work.edit(i);
  const ids = [gone.id, kept.id];
  const rename = (id) => (id === gone.id ? kept.id : id);
  const merged = mergedPerson(kept, gone);
  tree.people = tree.people.filter((p) => p.id !== gone.id).map((p) => (p.id === kept.id ? merged : p));
  tree.parentChild = moveLinks(tree.parentChild, ids, ['parent_id', 'child_id'], parentKey);
  tree.partnerships = moveLinks(tree.partnerships, ids, ['a_id', 'b_id'], pairKey).map((l) =>
    coupleLink(l.a_id, l.b_id, l.kind),
  );
  if (tree.parentChild.filter((l) => l.child_id === kept.id && l.kind === 'biological').length > 2)
    throw new Error(
      tr`After joining, this person would have more than two biological parents. If the parents are also entered twice, link them first.`,
    );
  const keptHasAccount = tree.accounts.some((a) => a.person === kept.id);
  tree.accounts = tree.accounts
    .filter((a) => !keptHasAccount || a.person !== gone.id)
    .map((a) => ({ ...a, person: rename(a.person) }));
  work.sync();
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

function checkSharedFiles(work, shared, chosen) {
  for (const i of shared) {
    const { canEdit, name } = work.files[i];
    if (!canEdit)
      throw new Error(
        tr`Both entries are in the file “${name}”, which you can only view. Ask its owner to join them.`,
      );
    if (!chosen.includes(i))
      throw new Error(tr`Tick the file “${name}”, because this person is in it twice.`);
  }
}

function checkMatch(work, rows, data) {
  const different = rows.find(({ i, id }) => !samePerson(work.copy(i, id), data));
  if (different)
    throw new Error(
      tr`The file “${work.files[different.i].name}” keeps different data, so the entries will not be joined. Tick that file or enter the same data it has.`,
    );
  if (!matchPeople(work.files).some((group) => rows.every(({ id }) => group.includes(id))))
    throw new Error(
      tr`One of the files has someone else with the same data, so the site cannot tell who is meant. Link those two entries first.`,
    );
}

function identityPatch(copy, data) {
  const patch = {};
  for (const field of ['first_name', 'birth_date', 'birth_place'])
    if (data[field] && !equal(field, copy[field], data[field])) patch[field] = data[field];
  const surnameField = data.birth_name ? 'birth_name' : 'last_name';
  if (surnameOf(copy) !== surnameOf(data) && data[surnameField]) patch[surnameField] = data[surnameField];
  return patch;
}

/** Links two entries of the same person: merges the rows within one file, and aligns the identifying data (`data`) across files. */
export function linkPeople(work, firstId, secondId, data, fileIds) {
  const [a, b] = [firstId, secondId].map((id) => work.person(id));
  const chosen = fileIds.map((id) => work.fileIndex(id));
  const shared = a.sources.filter((i) => b.sources.includes(i));
  const sources = unique([...a.sources, ...b.sources]);
  checkRelation(work, a, b);
  checkSharedFiles(work, shared, chosen);
  if (sources.length > 1 && !isKnown(data))
    throw new Error(
      tr`Enter the first name, surname and at least the year of birth. Without them the site cannot recognise this person.`,
    );

  const rows = sources.map((i) => ({ i, id: (work.copy(i, a.id) || work.copy(i, b.id)).id }));
  const pairs = shared.map((i) => [i, work.copy(i, a.id), work.copy(i, b.id)]);
  for (const [i, kept, gone] of pairs) mergeRows(work, i, kept, gone);
  for (const { i, id } of rows) {
    const patch = identityPatch(work.copy(i, id), data);
    if (chosen.includes(i) && Object.keys(patch).length) work.patch(i, id, patch);
  }
  if (rows.length > 1) checkMatch(work, rows, data);
  work.same.push(rows.map((row) => row.id));
  work.sync();
  return work.canon(rows[0].id);
}
