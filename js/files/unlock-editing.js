import { tr } from '../i18n/i18n.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast } from '../ui/feedback.js';
import { pickFiles } from './pick-files.js';

/** Files read as anyone with the link. Google allows changing them only after they are picked here. */
export const lockedFiles = (data) => data.files.filter((file) => file.isPublic).map((file) => file.id);

/** Returns whether any of these files can be edited now. */
export async function unlockEditing(app, ids) {
  const confirmed = await confirmDialog(
    tr`Turn on editing?`,
    ids.length > 1
      ? tr`Google will ask you to choose the files of this tree once: tick them all. Later you will edit them straight away.`
      : tr`Google will ask you to choose the file of this tree once. Later you will edit it straight away.`,
    tr`Choose on Drive`,
    { kind: 'primary' },
  );
  const picked = confirmed && (await pickFiles(app, ids));
  if (!picked) return false;
  app.store.add(picked);
  await app.reload();
  const canEdit = app.data.files.some((file) => ids.includes(file.id) && file.canEdit);
  if (!canEdit) toast(tr`You can only view this tree. Ask its owner for permission to edit.`, 'note');
  return canEdit;
}
