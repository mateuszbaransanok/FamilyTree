// Someone being added, whose card is open but who is not in the tree yet. Leaving the card adds them.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { lower } from '../lib/text.js';
import { visit } from '../app/visits.js';
import { findTwins } from '../data/twins.js';
import { toast } from '../ui/feedback.js';
import { commitNewPerson, commitRelative } from './commit.js';
import { blankPerson, isChanged, noChoices, ownFiles } from './draft.js';
import { sameRelatives } from './find-people.js';
import { filesForExisting, likelySurname, possiblePeople, relativeFrom } from './relation-fields.js';
import { typedPerson } from './twins.js';
import { addTyped } from './typed-data.js';
import { addedPhotos, readPersonForm } from './validate.js';

let lastNew = 0;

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
    id: `new-${(lastNew += 1)}`,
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

/** Positions of the files they will be in. */
export const fileIndexes = ({ data }, { files }) =>
  [...files].map((id) => data.files.findIndex((file) => file.id === id));

/** Who in the tree may be the one being added: { twins, isPossible }. `isPossible`: whether they can have this relation. */
export function newTwins(app, draft) {
  const { data, ix } = app;
  const { about, answers, values } = draft;
  const related = about ? sameRelatives(ix, about.anchor, relativeFrom(app, about, answers)) : new Set();
  const { twins } = findTwins(data, typedPerson(draft), fileIndexes(app, draft), {
    email: lower(values.account.trim()),
    related,
  });
  const possible = about && new Set(possiblePeople(app, about).map((p) => p.id));
  const allowed = twins.filter(({ id }) => !possible || related.has(id) || possible.has(id));
  return allowed.length ? { twins: allowed, isPossible: true } : { twins, isPossible: false };
}

/** The change as the tree shows it while someone types, or null when there is nothing to show. */
export function newChange(app) {
  const { draft } = app;
  if (!isChanged(draft) || !draft.files.size || newTwins(app, draft).twins.length) return null;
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
}

/** Leaving the card. Where nothing was entered, nobody is added. */
export async function acceptNew(app) {
  const { draft } = app;
  if (!isChanged(draft)) {
    dropNew(app);
    toast(tr`Nobody was added, because nothing was entered.`, 'note');
    return;
  }
  const relative = readNew(app, draft);
  if (!draft.files.size) throw appError(tr`Tick at least one file to save to.`, { field: 'files' });
  const { twins, isPossible } = newTwins(app, draft);
  if (twins.length)
    throw appError(
      isPossible
        ? tr`${fullName(twins[0])} is already in the tree. Join with this person or change the data.`
        : tr`${fullName(twins[0])} is already in the tree and cannot have this relation. Change the data.`,
      { field: 'first_name' },
    );
  const files = [...draft.files];
  if (draft.about) commitRelative(app, draft.about.anchor.id, relative, files);
  else commitNewPerson(app, relative.person, files, relative.sharing);
  app.selected = app.store.steps.at(-1).info.person.id; // their card stays open, now as of anyone else
  app.draft = null;
  await app.reload();
}

/** No second entry of someone already in the tree: they get the relation, and what was typed goes to their card, which opens. */
export async function joinNew(app, twin) {
  const { draft } = app;
  const relative = readNew(app, draft);
  const { about } = draft;
  if (about && possiblePeople(app, about).some(({ id }) => id === twin.id)) {
    const { person: _, sharing: __, ...relation } = relative;
    commitRelative(
      app,
      about.anchor.id,
      { ...relation, ...relativeFrom(app, about, draft.answers, twin.id) },
      filesForExisting(app, about.anchor, twin),
    );
    app.draft = null;
    await app.reload();
  }
  await addTyped(app, twin.id, relative);
}
