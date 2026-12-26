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

const back = tr`Keep editing`;

export const confirmSave = ({ steps }) =>
  confirmDialog(
    tr`Confirm changes`,
    html`${changesSummary(steps)}
      <p class="muted">You can restore the previous version in the sheet: File > Version history.</p>`,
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
    { back, kind: 'primary' },
  );
}

const confirmSkip = ({ step, message }) =>
  confirmDialog(
    tr`This change cannot be saved`,
    html`<p><b>${changedName(step)}</b>: ${message}</p>
      ${changeList(step.info.lines)}`,
    tr`Skip it and save the rest`,
    { back },
  );

/** Some files are already saved, so the rest just needs finishing. */
async function finishWriting(store, { rest, message }) {
  const again = await confirmDialog(tr`Saving is not finished`, message, tr`Try again`, {
    back: tr`Skip the rest`,
    kind: 'primary',
  });
  if (!again) return;
  try {
    await during(tr`Saving changes…`, () => store.writeAll(rest));
  } catch (error) {
    await finishWriting(store, { rest: error.rest || rest, message: error.message });
  }
}

/** Returns new IDs of people (old → new), or null when the user prefers to go back to editing. */
export async function writeChanges(store, forced = new Set(), skipped = new Set()) {
  try {
    const renamed = await during(tr`Saving changes…`, () => store.saveEdits({ forced, skipped }));
    toast(tr`Changes saved.`);
    return renamed;
  } catch (error) {
    if (error.rest) {
      await finishWriting(store, error);
      return new Map();
    }
    if (!error.step) throw error;
    const confirmed = await (error.clash ? confirmOverwrite(error) : confirmSkip(error));
    if (!confirmed) return null;
    (error.clash ? forced : skipped).add(error.step);
    return writeChanges(store, forced, skipped);
  }
}
