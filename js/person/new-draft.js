// Someone being added, whose card is open but who is not in the tree yet. Leaving the card adds them.
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { lower } from '../lib/text.js';
import { visit } from '../app/visits.js';
import { findAlike } from '../data/alike.js';
import { checkPossible, typedPerson } from './alike-note.js';
import { commitNewPerson, commitRelative } from './commit.js';
import { blankPerson, isChanged, noChoices, ownFiles } from './draft.js';
import { sameRelatives } from './find-people.js';
import { likelySurname, possiblePeople, relativeFrom } from './relation-fields.js';
import { addedPhotos, readPersonForm } from './validate.js';

let lastNew = 0;
export const newId = () => `new-${(lastNew += 1)}`;

/** Those of the relative. Nothing tells which of many files someone without relatives belongs to. */
function startFiles({ data }, anchor) {
  if (anchor) return ownFiles(data, anchor);
  const editable = data.files.filter((file) => file.canEdit);
  return editable.length === 1 ? [editable[0].id] : [];
}

/** `about`: the relation, see relationTo, with the `answers` about it, or null for someone with no relatives yet. */
export function newDraft(app, about = null, answers = {}) {
  const { anchor } = about ?? {};
  const { sex = '' } = answers;
  const surname = about ? likelySurname(app, about, answers, sex) : '';
  const start = blankPerson({ sex });
  return {
    ...start,
    ...noChoices(),
    id: newId(),
    isNew: true,
    about,
    answers,
    values: { ...start.values, last_name: surname },
    filled: { last_name: surname },
    files: new Set(startFiles(app, anchor)),
  };
}

/** Opens the card of someone new. */
export const openNew = (app, about, answers) =>
  visit(app, () => {
    app.draft = newDraft(app, about, answers);
    app.action = null; // opening it is an action of its own, to undo
    app.select(app.draft.id, { isFocusMoving: true });
    app.showChanges();
  });

/** Everything about them: the relation and what was typed. Throws an error with the name of the field to correct. */
function readNew(app, { about, answers, values, newPhotos }) {
  const person = readPersonForm(values, { newPhotos });
  return {
    ...(about && relativeFrom(app, about, answers)),
    person: { ...person, ...addedPhotos(newPhotos, person) },
    sharing: { share: values.share, shareMessage: values.shareMessage },
  };
}

/** Who in the tree is or may be the one being added: { same, alike, impossible }. `impossible`: the same data, but they cannot have this relation. */
export function likeNew(app, draft) {
  const { data, ix } = app;
  const { about, answers, values } = draft;
  const related = about ? sameRelatives(ix, about.anchor, relativeFrom(app, about, answers)) : new Set();
  const email = lower(values.account.trim());
  const sources = [...draft.files].map((id) => data.files.findIndex((file) => file.id === id));
  const { same, alike } = findAlike(
    data,
    { ...typedPerson(draft), id: draft.id },
    { email, sources, related },
  );
  const possible = about && new Set(possiblePeople(app, about).map((p) => p.id));
  const canBe = ({ id }) => !possible || related.has(id) || possible.has(id);
  return {
    same: same.filter(canBe),
    alike: alike.filter(canBe),
    impossible: same.filter((p) => !canBe(p)),
  };
}

/** The change as the tree shows it while someone types, or null when there is nothing to show. */
export function newChange(app) {
  const { draft } = app;
  if (!isChanged(draft) || !draft.files.size) return null;
  const { sharing: _, ...relative } = readNew(app, draft);
  const files = [...draft.files];
  return draft.about
    ? { id: draft.about.anchor.id, card: { ops: [{ op: 'add', ...relative }], files } }
    : { id: null, card: { create: relative.person, files } };
}

/** Closes the card of someone new, as if it was never opened. */
export function dropNew(app) {
  const anchor = app.draft.about?.anchor.id ?? null;
  app.draft = null;
  app.selected = app.current(anchor);
  if (app.selected) app.select(app.selected);
  else app.closePanel({ force: true });
  app.showChanges();
}

/** Throws an error with the name of the field to correct. Returns what is to be added, and `others`: see likeNew. */
export function checkNew(app) {
  const { draft } = app;
  const relative = readNew(app, draft);
  if (!draft.files.size) throw appError(tr`Tick at least one file to save to.`, { field: 'files' });
  const others = likeNew(app, draft);
  checkPossible(others);
  return { relative, others };
}

/** Adds them to the tree. */
export async function acceptNew(app) {
  const { draft } = app;
  const { relative, others } = checkNew(app);
  const files = [...draft.files];
  if (draft.about) commitRelative(app, draft.about.anchor.id, relative, files, others.same);
  else commitNewPerson(app, relative.person, files, relative.sharing, others.same);
  app.selected = app.store.steps.at(-1).info.person.id; // their card stays open, now as of anyone else
  app.draft = null;
  await app.reload();
}
