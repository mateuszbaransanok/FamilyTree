// What people get in the e-mail from Google when the tree is shared with them. Google sends plain text, so the link is written out.
import { tr } from '../i18n/i18n.js';

const siteLink = () => location.origin + location.pathname;

/** One text for everyone, whatever the files and permissions. */
export const letter = () =>
  [
    tr`I invite you to our family tree – ${siteLink()}`,
    tr`The data is in Google Sheets that I am sharing with you. The site shows them as one tree.`,
    tr`The first time, sign in with the Google account this message came to, click “Open files from Drive” and choose the files under “Shared with me”.`,
    tr`If you can edit, please change the data only on the site, not in the sheet itself: click “Edit”, and then “Save”. If you can only view and you notice a mistake, write to me and I will add it.`,
  ].join('\n\n');
