// Leaving the open card: its changes go to the list to save. Differences may stay, but nobody becomes two people unasked.
import { tr } from '../i18n/i18n.js';
import { confirmDialog } from '../ui/dialog.js';
import { $, html } from '../ui/dom.js';
import { askIfSame } from './alike-dialog.js';
import { newlyAlike } from './alike-note.js';
import { commitDraft, draftChange, filesSplitOff } from './commit.js';
import { isChanged, isLeaving } from './draft.js';
import { reasonFor } from './files-section.js';
import { cancelLink, cancelSplit, linkWith, stillOne } from './link.js';
import { confirmTogether } from './split-dialog.js';
import { acceptNew, checkNew, dropNew } from './new-draft.js';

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

const confirmEmpty = () =>
  confirmDialog(
    tr`This person will not be added`,
    tr`Nothing was entered, so nobody new will be in the tree.`,
    tr`Do not add`,
    { back: tr`Back to editing`, kind: 'primary' },
  );

/** Asks about those who were not similar before. Returns false when the card stays open: to correct it, or to link it with someone. */
async function acceptAlike(app, people) {
  if (!people.length || app.draft.isLinking) return true;
  const { linkTo, isApart } = await askIfSame(app, people);
  if (linkTo) await linkWith(app, linkTo);
  return !!isApart;
}

/** Returns false when the user goes back to the card. */
async function acceptNewCard(app) {
  if (isChanged(app.draft)) {
    const { alike } = checkNew(app).others;
    if (!(await acceptAlike(app, alike))) return false;
    await acceptNew(app);
    return true;
  }
  if (!(await confirmEmpty())) {
    $('[name="first_name"]', app.panel)?.focus();
    return false;
  }
  dropNew(app);
  return true;
}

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

/** Returns false when the user goes back to the card. Nothing is saved while the entry would still be the same person. */
async function acceptSplit(app) {
  const change = draftChange(app);
  const together = change && stillOne(app, change.card);
  if (together) {
    if (!(await confirmTogether(reasonFor(together.data, together.person)))) {
      $('[name="birth_date"]', app.panel)?.focus();
      return false;
    }
  }
  if (!change || together) {
    await cancelSplit(app);
    return true;
  }
  commitDraft(app);
  await app.reload();
  return true;
}

/** Returns false when the user goes back to the card. Throws an error with the name of the field to correct. */
export async function acceptCard(app) {
  if (app.draft?.isNew) return acceptNewCard(app);
  if (app.draft?.link) return acceptLink(app);
  if (app.draft?.split) return acceptSplit(app);
  const split = filesSplitOff(app);
  if (app.draft && !isLeaving(app.draft) && !(await acceptAlike(app, newlyAlike(app, app.draft))))
    return false;
  if (split && !(await confirmSplit(split))) return false;
  if (commitDraft(app)) await app.reload();
  return true;
}
