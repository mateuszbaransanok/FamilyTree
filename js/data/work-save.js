import { tr } from '../i18n/i18n.js';
import { isEmail, lower } from '../lib/text.js';
import { setAccount } from './work-account.js';
import { copyTo } from './work-copy.js';
import { addRelative, copyRelations, removeRelation, setParentKind, setPartner } from './work-relations.js';

/** `at`: files with this person to save in, `add`: files to add them to, `skip`: files to leave unchanged. */
function chooseFiles(work, id, fileIds) {
  const p = work.person(id);
  const editable = p.sources.filter((i) => work.files[i].canEdit);
  if (!editable.length) work.edit(p.home); // says that the file is view-only
  if (!fileIds) return { at: editable.slice(0, 1), add: [], skip: [] };
  const chosen = fileIds.map((file) => work.fileIndex(file));
  const at = editable.filter((i) => chosen.includes(i));
  const add = chosen.filter((i) => !p.sources.includes(i));
  if (!at.length && !add.length) throw new Error(tr`Choose at least one file.`);
  return { at, add, skip: editable.filter((i) => !chosen.includes(i)) };
}

function saveAccount(work, id, account, at, skip) {
  const email = lower(account);
  if (email && !isEmail(email)) throw new Error(tr`This does not look like an e-mail address.`);
  setAccount(work, at, id, email, skip);
}

/** Someone without a year of birth is known to one file only, so the relationship with them goes there. */
function saveNewRelative(work, id, op, at) {
  const main = at.find((i) => op.existing && work.isIn(i, op.existing)) ?? at[0];
  const added = addRelative(work, main, id, op);
  if (op.person?.account) saveAccount(work, added, op.person.account, [main], []);
  const relatives = [id, op.other, op.spouse, ...(op.children || [])].filter(Boolean);
  for (const i of at) {
    if (i === main) continue;
    if (!op.existing && work.isRecognizable(added)) copyTo(work, [added], i);
    const me = work.canon(added);
    const near = relatives.map((x) => work.canon(x));
    const fits = (x) => work.isIn(i, x) || work.isRecognizable(x);
    copyRelations(
      work,
      i,
      (a, b) => ((a === me && near.includes(b)) || (b === me && near.includes(a))) && fits(a) && fits(b),
    );
  }
}

function saveRelations(work, id, ops, at, skip) {
  for (const op of ops) {
    if (op.op === 'kind') setPartner(work, at[0], id, op.x, op.kind, skip);
    else if (op.op === 'parentKind') {
      const [parent, child] = op.relation === 'parent' ? [op.x, id] : [id, op.x];
      setParentKind(work, parent, child, op.kind, skip);
    } else if (op.op === 'unlink') removeRelation(work, op.relation, id, op.x, skip);
    else saveNewRelative(work, id, op, at);
  }
}

/** Someone with no relationships. */
export function createPerson(work, { create: person, file }) {
  const i = work.fileIndex(file);
  const id = work.create(i, person);
  if (person.account) saveAccount(work, id, person.account, [i], []);
  return work.canon(id);
}

/** Saves the card in `files`, or without them in the file the person lives in. */
export function saveCard(work, personId, card) {
  const { patch = {}, account, ops = [], files } = card;
  const chosen = chooseFiles(work, personId, files);
  const { add, skip } = chosen;
  const hasPatch = Object.keys(patch).length > 0;
  let id = personId;
  if (hasPatch) for (const i of chosen.at) work.patch(i, id, patch);
  for (const i of add) {
    copyTo(work, [id], i);
    id = work.canon(id);
    if (hasPatch) work.patch(i, id, patch);
  }
  const at = [...chosen.at, ...add].sort((a, b) => a - b);
  if (account != null) saveAccount(work, id, account, at, skip);
  saveRelations(work, id, ops, at, skip);
  return work.canon(id);
}

/** Removes people from one file together with their relationships there. */
export function removeEntries(work, i, ids) {
  const gone = new Set(ids.map((id) => work.copy(i, id)?.id).filter(Boolean));
  if (!gone.size) return;
  const tree = work.edit(i);
  tree.people = tree.people.filter((p) => !gone.has(p.id));
  tree.parentChild = tree.parentChild.filter((l) => !gone.has(l.parent_id) && !gone.has(l.child_id));
  tree.partnerships = tree.partnerships.filter((l) => !gone.has(l.a_id) && !gone.has(l.b_id));
  tree.accounts = tree.accounts.filter((a) => !gone.has(a.person));
  work.sync();
}

/** Returns the ID of the entry left in another file. */
export function removePerson(work, id, fileIds) {
  const { home, sources } = work.person(id);
  const from = fileIds ? fileIds.map((file) => work.fileIndex(file)) : [home];
  const left = sources.find((i) => !from.includes(i));
  const remaining = left === undefined ? undefined : work.copy(left, id).id;
  for (const i of from) removeEntries(work, i, [id]);
  return remaining;
}
