// Sharing the tree with the person whose address is on the card.
import { shareDialog } from './share-dialog.js';

export const canShareWith = ({ data, store }, email) =>
  email !== store.email && data.files.some((file) => file.canShare);

/** `p`: whose card it is. Someone just being added is in no file yet, so for them it starts as usual. */
export const shareWith = (app, email, p) => shareDialog(app, { email, owner: p });
