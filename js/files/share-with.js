// Sharing the tree with the person whose address is on the card.
import { shareDialog } from './share-dialog.js';

export const canShareWith = ({ data, store }, email) =>
  email !== store.email && data.files.some((file) => file.canShare);

export const shareWith = (app, email) => shareDialog(app, email);
