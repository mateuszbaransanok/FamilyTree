// Leaving the open card: its changes go to the list to save. Differences may stay, but nobody becomes two people unasked.
import { tr } from '../i18n/i18n.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast } from '../ui/feedback.js';
import { commitDraft, filesSplitOff, typedLeft } from './commit.js';
import { LABELS } from './labels.js';
import { acceptNew } from './new-draft.js';

const confirmSplit = (files) =>
  confirmDialog(
    tr`These will be two separate people`,
    tr`After this change the tree will have two people: one with the new data and one with the old. The old data stay in: ${files}, because you can only view it.`,
    tr`Change and separate`,
    { back: tr`Back to editing`, kind: 'primary' },
  );

/** Returns false when the user goes back to the card. Throws an error with the name of the field to correct. */
export async function acceptCard(app) {
  if (app.draft?.isNew) {
    await acceptNew(app);
    return true;
  }
  const split = filesSplitOff(app);
  if (split && !(await confirmSplit(split))) return false;
  const left = typedLeft(app).map((field) => LABELS[field].toLowerCase());
  if (commitDraft(app)) await app.reload();
  if (left.length) toast(tr`Stays as it was in the tree: ${left.join(', ')}.`, 'note');
  return true;
}
