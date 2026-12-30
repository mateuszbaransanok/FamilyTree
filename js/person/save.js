// The shared save: confirming all changes, and questions when someone else changed the sheet in the meantime.
import { tr } from '../i18n/i18n.js';
import { confirmDialog } from '../ui/dialog.js';
import { bold, html } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { changedName } from './commit.js';
import { chooseVersions } from './clash-dialog.js';
import { changeList } from './save-notes.js';
import { changesSummary } from './summary.js';

export const confirmSave = ({ steps }) =>
  confirmDialog(
    html`Confirm changes
      <help-tip>You can restore the previous version in the sheet: File > Version history.</help-tip>`,
    changesSummary(steps),
    tr`Save`,
    { kind: 'primary', className: 'wide' },
  );

// ---- When something gets in the way ----
// Data someone else saved in the meantime: js/person/clash-dialog.js.
/** `isOnly`: nothing else would be saved. */
const confirmSkip = ({ step, message }, isOnly) =>
  confirmDialog(
    tr`This change cannot be saved`,
    html`<p>${bold(changedName(step))}: ${message}</p>
      ${changeList(step.info.lines)}`,
    isOnly ? tr`Discard this change` : tr`Skip it and save the rest`,
  );

/** Some files are already saved, so the rest just needs finishing. */
const confirmFinishing = ({ message }) =>
  confirmDialog(tr`Saving is not finished`, message, tr`Try again`, {
    back: tr`Skip the rest`,
    kind: 'primary',
  });

/**
 * Saves with `run`. When only some files got the changes, asks whether to finish, and `finish` writes the rest.
 * Returns what `run` returned, or false when the rest is skipped: the changes are gone, and the next load reads the files again.
 */
export async function saveUntilDone(store, run, finish = run) {
  try {
    return await during(tr`Saving changes…`, run);
  } catch (error) {
    if (!error.isPartial) throw error;
    if (await confirmFinishing(error)) return saveUntilDone(store, finish);
    store.discardEdits();
    return false;
  }
}

/**
 * Returns null when the user prefers to go back to editing, or { renamed, skipped, isDiscarded }: `renamed`: new IDs of
 * people (old → new), `skipped`: the steps left out, `isDiscarded`: the rest was skipped and the changes are gone.
 */
export async function writeChanges(store, decided = new Map(), skipped = new Set()) {
  const { steps } = store; // the save clears the list
  try {
    const renamed = await saveUntilDone(store, () => store.saveEdits({ decided, skipped }));
    if (!renamed) return { renamed: new Map(), skipped, isDiscarded: true };
    if (steps.every((step) => skipped.has(step))) toast(tr`Nothing was saved.`, 'note');
    else toast(tr`Changes saved.`);
    return { renamed, skipped, isDiscarded: false };
  } catch (error) {
    if (error.clashes) {
      const chosen = await chooseVersions(error.clashes);
      return chosen && writeChanges(store, new Map([...decided, ...chosen]), skipped);
    }
    if (!error.step) throw error;
    const isOnly = steps.every((step) => step === error.step || skipped.has(step));
    if (!(await confirmSkip(error, isOnly))) return null;
    skipped.add(error.step);
    return writeChanges(store, decided, skipped);
  }
}
