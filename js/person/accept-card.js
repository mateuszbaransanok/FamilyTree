// Leaving the open card: its changes go to the list to save. Differences may stay, but nobody becomes two people unasked.
import { tr } from '../i18n/i18n.js';
import { confirmDialog } from '../ui/dialog.js';
import { commitDraft, filesSplitOff } from './commit.js';
import { cancelLink } from './link.js';
import { $, html } from '../ui/dom.js';
import { acceptNew } from './new-draft.js';

const confirmSplit = (files) =>
  confirmDialog(
    tr`These will be two separate people`,
    tr`After this change the tree will have two people: one with the new data and one with the old. The old data stay in: ${files}, because you can only view it.`,
    tr`Change and separate`,
    { back: tr`Back to editing`, kind: 'primary' },
  );

const confirmApart = (reason) =>
  confirmDialog(
    tr`These people will not be linked`,
    html`<p>${reason}</p>
      <p>Without it they stay two people, and what you entered while linking them will be lost.</p>`,
    tr`Do not link`,
    { back: tr`Back to editing`, kind: 'primary' },
  );

/** Returns false when the user wants to go on linking. */
async function acceptLink(app) {
  try {
    commitDraft(app);
  } catch (error) {
    if (!error.isApart) throw error;
    if (!(await confirmApart(error.message))) {
      $(`[name="${error.field}"]`, app.panel)?.focus();
      return false;
    }
    await cancelLink(app);
    return true;
  }
  await app.reload();
  return true;
}

/** Returns false when the user goes back to the card. Throws an error with the name of the field to correct. */
export async function acceptCard(app) {
  if (app.draft?.isNew) {
    await acceptNew(app);
    return true;
  }
  if (app.draft?.link) return acceptLink(app);
  const split = filesSplitOff(app);
  if (split && !(await confirmSplit(split))) return false;
  if (commitDraft(app)) await app.reload();
  return true;
}
