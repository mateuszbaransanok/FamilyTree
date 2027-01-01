// Turns the card draft into a change waiting for the shared save. The tree shows it right away.
import { fullName } from '../family/names.js';
import { shareChange } from '../files/share-on-save.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { checkPossible, newlySame, othersLike, typedPerson } from './alike-note.js';
import { aboutData, collectChanges, newPersonLines, relativeLines, removalLines } from './changes.js';
import { filesOf, isDirty, isLeaving, ownFiles } from './draft.js';
import { filesWithOtherKind } from './kept-values.js';
import { LABELS } from './labels.js';
import { fieldToSettle } from './link.js';
import { splitRelationId } from './relations.js';
import { saveNote, savedIn, splitFrom } from './save-notes.js';

function removal(app, draft) {
  const { base, removeFrom } = draft;
  const lines = removalLines(app, draft);
  if (app.data.people.length === 1)
    throw appError(tr`This is the last person in the tree, so they cannot be removed.`);
  const out = [...removeFrom];
  return { card: { onlyRemove: true, out }, info: { person: base, lines, files: savedIn(app.data, out) } };
}

/** The view-only files that keep another kind of some relationship changed in the card. */
const otherKinds = (app, draft) =>
  [...draft.changedKinds.keys()]
    .filter((key) => !draft.removedRelations.has(key))
    .flatMap((key) => filesWithOtherKind(app, draft, ...splitRelationId(key)));

function cardChange(app, draft) {
  const { base } = draft;
  if (!othersLike(app, base).impossible.length) checkPossible(othersLike(app, typedPerson(draft)));
  const { card, lines } = collectChanges(app, draft);
  const sharing = shareChange(app, draft.values, filesOf(app.data, base));
  if (sharing) lines.push(...sharing.lines);
  if (!lines.length && !draft.link) return null;
  const same = draft.split ? [] : newlySame(app, draft).map(({ id }) => id);
  const linked = draft.link?.ids ?? (same.length ? [base.id, ...same] : []);
  const note = saveNote(app, base, card.patch, card.files, card.account, otherKinds(app, draft), {
    isListed: linked.length > 0,
    isSplit: !!draft.split,
  });
  return {
    card,
    info: { person: base, lines, linked, note, files: savedIn(app.data, card.files), share: sharing?.share },
  };
}

/** The open card as a change to save, or null when there is none. Throws an error with the name of the field (`field`) to correct. */
export function draftChange(app) {
  const { draft } = app;
  if (!isDirty(app)) return null;
  // After the removal the rest of the card no longer matters.
  return isLeaving(draft) ? removal(app, draft) : cardChange(app, draft);
}

/** Names of the files where the person would stay under the old data, as someone else. */
export function filesSplitOff(app) {
  const { draft } = app;
  const change = draft && draftChange(app);
  return change && !change.card.onlyRemove && !draft.link ? splitFrom(app, draft.base, change.card) : '';
}

/** Returns true when there was something to add. */
export function commitDraft(app) {
  const { draft, store } = app;
  const change = draftChange(app);
  if (!change) return false;
  try {
    app.selected = store.edit(draft.id, change.card, change.info) ?? null;
  } catch (error) {
    if (error.isApart) error.field = fieldToSettle(app);
    throw error;
  }
  app.draft = null;
  return true;
}

/** The next changes to a new person join this one in the summary, so it needs their new ID. `same`: who in the tree they turned out to be. */
function nameCreated(store, info, same) {
  const { created } = store.steps.at(-1);
  const { id } = created.find((entry) => !entry.source);
  info.person.id = id;
  if (same.length) info.linked = [id, ...same.map((p) => p.id)];
}

/** Sharing with a new person, chosen while adding them. */
function addSharing(app, info, values, files) {
  const sharing = shareChange(app, values, files);
  if (!sharing) return;
  info.share = sharing.share;
  info.lines.push(...sharing.lines);
}

/** People already in the tree whom the last change wrote into another file, because a relation needs both of them there. */
function placedLines({ store, data, ix }) {
  const origins = new Map();
  return store.steps.at(-1).created.flatMap(({ id, file, source }) => {
    const origin = origins.get(source) ?? source;
    origins.set(id, origin);
    const person = ix.byId.get(origin);
    if (!person) return []; // the new person
    const { name } = data.files.find((x) => x.id === file);
    return [{ text: tr`${fullName(person)} will be added to file: ${name}`, sign: 'plus' }];
  });
}

/** `files`: IDs of the files to write the relation to, together with everyone it is about, `same`: who in the tree the new person turned out to be. */
export function commitRelative(app, id, { sharing, ...relative }, files, same = []) {
  const { store, data } = app;
  const anchor = app.ix.byId.get(id);
  const { existing, person } = relative;
  const lines = relativeLines(app, anchor, relative);
  const info = {
    person: existing ? anchor : { ...person },
    isNew: !existing,
    lines: existing ? lines : [...newPersonLines(person).map(aboutData), ...lines],
    files: savedIn(data, files),
    touched: existing ? [id, existing] : [],
  };
  if (!existing) addSharing(app, info, { ...person, ...sharing }, files);
  app.selected = store.edit(id, { ops: [{ op: 'add', ...relative }], files }, info);
  if (!existing) nameCreated(store, info, same);
  info.lines.push(...placedLines(app));
}

/** Writes the account on this card, in every file of theirs that may be edited. */
export function commitAccount(app, p, account) {
  const { store, data } = app;
  const files = ownFiles(data, p);
  const info = {
    person: p,
    lines: [{ label: LABELS.account, from: app.access.accounts[p.id] || '', to: account }],
    note: saveNote(app, p, {}, files, account),
    files: savedIn(data, files),
  };
  return store.edit(p.id, { base: p, account, files }, info);
}

export function commitNewPerson(app, person, files, sharing, same = []) {
  const { store, data } = app;
  const info = {
    person: { ...person },
    isNew: true,
    lines: newPersonLines(person).map(aboutData),
    files: savedIn(data, files),
  };
  addSharing(app, info, { ...person, ...sharing }, files);
  const id = store.edit(null, { create: person, files }, info);
  nameCreated(store, info, same);
  return id;
}

/** How many changes wait to be saved, including the open card. */
export const changeCount = (app) => app.store.steps.length + (isDirty(app) ? 1 : 0);

/** Who is marked in the tree: person → 'edited' or 'new'. */
export function changeMarks(app, data = app.data) {
  const { store, draft } = app;
  const marks = new Map();
  const mark = (ids, kind) =>
    ids
      .map((id) => data.canon(id))
      .filter((id) => data.byId.has(id))
      .forEach((id) => marks.set(id, kind));
  for (const { info, saved } of store.steps) mark(info.touched ?? [saved], 'edited');
  if (isDirty(app) && !draft.isNew) mark([draft.id], 'edited');
  for (const { created } of store.steps)
    mark(
      created.filter((entry) => !entry.source).map((entry) => entry.id),
      'new',
    );
  return marks;
}

export const changedName = (step) => fullName(step.info.person);
