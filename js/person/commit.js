// Turns the card draft into a change waiting for the shared save. The tree shows it right away.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { collectChanges, newPersonLines, relativeLines, removalLines } from './changes.js';
import { isDirty } from './draft.js';
import { LABELS } from './labels.js';
import { linkNote, saveNote, savedIn } from './save-notes.js';

function removal(app, draft) {
  const { base, removeFrom } = draft;
  const lines = removalLines(app, draft);
  if (app.data.people.length === 1)
    throw appError(tr`This is the last person in the tree, so they cannot be removed.`);
  return { card: { onlyRemove: true, out: [...removeFrom] }, info: { person: base, lines } };
}

function cardChange(app, draft) {
  const { base, link } = draft;
  const { card, lines } = collectChanges(app, draft);
  if (!draft.saveTo.size) throw appError(tr`Tick at least one file to save to.`, { field: 'files' });
  if (!lines.length) return null;
  const note = link ? linkNote(app, draft) : saveNote(app, base, card.patch, draft, card.account);
  return { card, info: { person: base, lines, note, files: savedIn(app.data, base, draft.saveTo) } };
}

/** The open card as a change to save, or null when there is none. Throws an error with the name of the field (`field`) to correct. */
export function draftChange(app) {
  const { draft } = app;
  if (!isDirty(app)) return null;
  // When only the removal is left, the rest of the card no longer matters.
  const isRemoval = draft.removeFrom.size > 0 && !draft.saveTo.size;
  return isRemoval ? removal(app, draft) : cardChange(app, draft);
}

/** Returns true when there was something to add. */
export function commitDraft(app) {
  const { draft, store } = app;
  const change = draftChange(app);
  if (!change) return false;
  app.selected = store.edit(draft.id, change.card, change.info) ?? null;
  app.draft = null;
  return true;
}

/** The next changes to a new person join this one in the summary, so it needs their new ID. */
function nameCreated(store, info) {
  const { created } = store.steps.at(-1);
  info.person.id = created.find((entry) => !entry.source).id;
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

export function commitRelative(app, id, relative, saveTo) {
  const { store, data } = app;
  const anchor = app.ix.byId.get(id);
  const { existing, person } = relative;
  const lines = relativeLines(app, anchor, relative);
  const info = {
    person: existing ? anchor : { ...person },
    isNew: !existing,
    lines: existing ? lines : [...newPersonLines(person), ...lines],
    note: saveNote(app, anchor, {}, { saveTo, removeFrom: new Set() }),
    files: savedIn(data, anchor, saveTo),
    touched: existing ? [id, existing] : [],
  };
  app.selected = store.edit(id, { ops: [{ op: 'add', ...relative }], files: [...saveTo] }, info);
  if (!existing) nameCreated(store, info);
  info.lines.push(...placedLines(app));
}

/** Writes the account on this card, in every file of theirs that may be edited. */
export function commitAccount(app, p, account) {
  const { store, data } = app;
  const saveTo = new Set(p.sources.filter((i) => data.files[i].canEdit).map((i) => data.files[i].id));
  const info = {
    person: p,
    lines: [{ label: LABELS.account, from: app.access.accounts[p.id] || '', to: account }],
    note: saveNote(app, p, {}, { saveTo, removeFrom: new Set() }, account),
    files: savedIn(data, p, saveTo),
  };
  return store.edit(p.id, { base: p, account, files: [...saveTo] }, info);
}

export function commitNewPerson({ store, data }, person, files) {
  const info = {
    person: { ...person },
    isNew: true,
    lines: newPersonLines(person),
    files:
      data.files.length > 1 &&
      data.files
        .filter(({ id }) => files.includes(id))
        .map(({ name }) => name)
        .join(', '),
  };
  const id = store.edit(null, { create: person, files }, info);
  nameCreated(store, info);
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
  if (isDirty(app)) mark([draft.id], 'edited');
  for (const { created } of store.steps)
    mark(
      created.filter((entry) => !entry.source).map((entry) => entry.id),
      'new',
    );
  return marks;
}

export const changedName = (step) => fullName(step.info.person);
