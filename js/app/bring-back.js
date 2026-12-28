// Opening and restoring people removed since the last save.
import { tr } from '../i18n/i18n.js';
import { messageOf } from '../lib/errors.js';
import { removalDraft } from '../person/removed-people.js';
import { toast } from '../ui/feedback.js';
import { stateOf } from './edit-history.js';

/** Takes the removal off the list to save. `onRead`: runs before anything is drawn. Returns false when that is not possible. */
async function takeBack(app, step, onRead) {
  try {
    app.store.takeBack(step);
  } catch (error) {
    toast(tr`This person does not fit the later changes: ${messageOf(error)}`, 'bad');
    return false;
  }
  await app.reload({ onRead });
  return true;
}

/** Like `app.current`, but someone removed opens again, with the removal in the card. Null when they cannot. */
export async function reach(app, id) {
  const now = app.current(id);
  if (now || !app.removed.has(id)) return now;
  const { step } = app.removed.get(id);
  const isBack = await takeBack(app, step, () => {
    app.selected = id;
    app.draft = removalDraft(app, id, step.card.out);
    app.history.replace(stateOf(app)); // the removal only moves from the list to the card, so there is nothing to undo
  });
  return isBack ? id : null;
}

/** Brings a removed person back with all their relations, from the card of a relative. */
export const restorePerson = (app, id) => takeBack(app, app.removed.get(id).step);
