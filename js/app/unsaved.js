// A copy of the unsaved changes, kept in the browser. A phone may close a page in the background without a word, and then
// the changes come back from here. Only one tab at a time keeps its changes, and while it does, the others leave the copy alone.
import { reviveSteps } from '../data/edits.js';
import { tr } from '../i18n/i18n.js';
import { bigStore } from '../lib/big-storage.js';
import { newId } from '../person/new-draft.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, Raw, html } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { hasPerson, showState } from './undo.js';

const KEY = 'unsaved';
const LOCK = 'familytree-unsaved';
const PAUSE = 500; // someone who is typing makes many changes

// ---- What is kept ----
/** Only what is needed to make the changes again, without the files. `note` is HTML, and the browser keeps only its text. */
export const packSteps = (steps) =>
  steps.map(({ id, card, info, created }) => ({
    id,
    card,
    created,
    info: { ...info, note: info.note && String(info.note) },
  }));

const unpackSteps = (steps) =>
  steps.map((step) => ({ ...step, info: { ...step.info, note: step.info.note && new Raw(step.info.note) } }));

/** Whether the card that was open can be opened again: everyone it is about is in the files, under the same ID. */
function fitsDraft(files, renamed, draft) {
  const about = draft.isNew ? [draft.about?.anchor.id] : [draft.id, ...(draft.link?.ids ?? [])];
  return (
    about.filter(Boolean).every((id) => hasPerson(files, id)) &&
    [...renamed].every(([before, now]) => before === now)
  );
}

/** The kept changes on freshly read files: { files, steps, draft, lost }. `lost`: how many of them do not fit any more. */
export function unpack(files, kept) {
  const { renamed, lost, ...revived } = reviveSteps(files, unpackSteps(kept.steps));
  if (!kept.draft) return { ...revived, draft: null, lost };
  if (!fitsDraft(revived.files, renamed, kept.draft)) return { ...revived, draft: null, lost: lost + 1 };
  const draft = kept.draft.isNew ? { ...kept.draft, id: newId() } : kept.draft;
  return { ...revived, draft, lost };
}

// ---- Whose copy it is ----
let taken = null; // a promise, while the copy belongs to this tab or is just being taken
let letGo = null;

/** Returns false when another tab keeps its changes there. */
async function takeCopy() {
  if (!navigator.locks) return true;
  taken ??= new Promise((resolve) => {
    navigator.locks.request(LOCK, { ifAvailable: true }, (lock) => {
      resolve(!!lock);
      return lock && new Promise((release) => (letGo = release)); // held until then
    });
  });
  const isOurs = await taken;
  if (!isOurs) taken = null;
  return isOurs;
}

function leaveCopy() {
  letGo?.();
  letGo = taken = null;
}

// ---- Keeping ----
let timer = null;
let seen = null; // the last state of editing that was kept or waits for it
let waiting = null; // what to write once the pause ends
let hasCopy = false; // since editing was turned on
let found = null; // changes from before the page was closed, neither restored nor discarded yet

async function write() {
  clearTimeout(timer);
  const copy = waiting;
  waiting = null;
  const isEmpty = !copy?.steps.length && !copy?.draft;
  if (!copy || (isEmpty && !hasCopy)) return;
  hasCopy = true;
  if (!(await takeCopy())) return;
  if (!isEmpty) await bigStore.setItem(KEY, copy);
  else await bigStore.removeItem(KEY);
}

/** After every change in edit mode. */
export function keepUnsaved({ history: { now }, store }) {
  if (now === seen) return;
  seen = now;
  waiting = { email: store.email, files: [...store.ids], steps: packSteps(now.steps), draft: now.draft };
  clearTimeout(timer);
  timer = setTimeout(write, PAUSE);
}

/** The page is being hidden, and may never come back. */
export const keepUnsavedNow = () => write();

/** Also the copy of another tab, because signing out ends every one of them. */
export async function forgetUnsaved() {
  clearTimeout(timer);
  waiting = found = null;
  hasCopy = false;
  await bigStore.removeItem(KEY);
  leaveCopy();
}

/** Editing has ended: the changes are saved or discarded. */
export async function endKeeping() {
  clearTimeout(timer);
  waiting = null;
  if (hasCopy) await forgetUnsaved();
}

// ---- Coming back ----
const isAbout = (kept, { store, tree, access }) =>
  !!tree && access.canEdit && kept.email === store.email && String(kept.files) === String(store.ids);

/** Returns 'restore', 'discard', or '' when the window was closed without an answer. */
const askWhatToDo = (count) =>
  new Promise((resolve) => {
    let answer = '';
    const el = dialog(
      html`<h2>You have unsaved changes</h2>
        <p>${tr`The page was closed before they were saved. Changes: ${count}.`}</p>
        <div class="actions">
          <button class="btn" data-discard>Discard changes</button>
          <button class="btn primary" data-restore>Restore</button>
        </div>`,
    );
    for (const name of ['discard', 'restore'])
      $(`[data-${name}]`, el).onclick = () => {
        answer = name;
        el.close();
      };
    el.addEventListener('close', () => resolve(answer));
  });

/** Opens edit mode as it was. All of it is one change to undo. */
async function restore(app, kept) {
  app.startEdit();
  await null; // the history starts from the files without these changes
  const { lost, ...state } = unpack(app.store.shown, kept);
  const { steps, draft } = state;
  const about = [draft?.id, steps.at(-1)?.saved].filter(Boolean);
  await showState(app, { ...state, about, between: [app.history.now, state] });
  if (draft) app.select(draft.id); // also on a phone, to go on typing
  if (lost)
    toast(
      tr`Not restored: ${lost}. These changes are saved already, or they do not fit the files any more.`,
      'note',
    );
}

/** Asks about the changes found. Returns false when there is nothing to ask about or they were discarded. */
export async function askAboutUnsaved(app) {
  if (!found || !isAbout(found, app)) return false;
  const kept = found;
  const answer = await askWhatToDo(kept.steps.length + (kept.draft ? 1 : 0));
  if (answer === 'discard') await forgetUnsaved();
  if (answer === 'restore') {
    found = null;
    hasCopy = true;
    await restore(app, kept);
  }
  return answer !== 'discard';
}

/** When the site starts. Returns the same as askAboutUnsaved. */
export async function findUnsaved(app) {
  if (!(await takeCopy())) return false; // another tab is editing now
  found = await bigStore.getItem(KEY);
  const isAsked = await askAboutUnsaved(app);
  if (!app.isEditing) leaveCopy();
  return isAsked;
}

/** `count`: how many changes would be lost. */
export const confirmDiscard = async (count) =>
  !count ||
  confirmDialog(
    tr`Discard changes?`,
    tr`Unsaved changes will be lost. Changes: ${count}.`,
    tr`Discard changes`,
    { back: tr`Back to editing` },
  );
