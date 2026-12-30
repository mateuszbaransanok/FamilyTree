// The shared save: confirming all changes, and questions when someone else changed the sheet in the meantime.
import { PHOTO_FIELDS } from '../data/fields.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { confirmDialog } from '../ui/dialog.js';
import { html } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { changedName } from './commit.js';
import { LABELS } from './labels.js';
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
const isShort = (key) => key in LABELS && !PHOTO_FIELDS.includes(key);

function confirmOverwrite({ clash, now, step }) {
  const lines = clash.map((key) =>
    isShort(key)
      ? { label: LABELS[key], from: String(now[key]), to: String(step.card.patch[key]) }
      : { label: tr`Photo or coordinates`, from: tr`changed`, to: tr`your version` },
  );
  return confirmDialog(
    tr`Someone changed the same data`,
    html`<p class="muted">
        ${fullName(now)}: someone else saved this data while you were editing. You can replace it with yours.
      </p>
      ${changeList(lines)}`,
    tr`Save my version`,
    { kind: 'primary' },
  );
}

/** `isOnly`: nothing else would be saved. */
const confirmSkip = ({ step, message }, isOnly) =>
  confirmDialog(
    tr`This change cannot be saved`,
    html`<p><b>${changedName(step)}</b>: ${message}</p>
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
export async function writeChanges(store, forced = new Set(), skipped = new Set()) {
  const { steps } = store; // the save clears the list
  try {
    const renamed = await saveUntilDone(store, () => store.saveEdits({ forced, skipped }));
    if (!renamed) return { renamed: new Map(), skipped, isDiscarded: true };
    if (steps.every((step) => skipped.has(step))) toast(tr`Nothing was saved.`, 'note');
    else toast(tr`Changes saved.`);
    return { renamed, skipped, isDiscarded: false };
  } catch (error) {
    if (!error.step) throw error;
    const isOnly = steps.every((step) => step === error.step || skipped.has(step));
    const confirmed = await (error.clash ? confirmOverwrite(error) : confirmSkip(error, isOnly));
    if (!confirmed) return null;
    (error.clash ? forced : skipped).add(error.step);
    return writeChanges(store, forced, skipped);
  }
}
