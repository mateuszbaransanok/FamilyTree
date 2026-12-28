// What people get in the e-mail from Google when the tree is shared with them. Google sends plain text, so the link is written out.
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';

const siteLink = () => location.origin + location.pathname;

const aboutData = (isMany) =>
  isMany
    ? [
        tr`All the data is in Google Sheets files that I am sharing with you now. The site shows them as one tree.`,
        tr`The first time, sign in with the Google account this message came to, click “Open files from Drive” and tick these files under “Shared with me”.`,
      ]
    : [
        tr`All the data is in a Google Sheets file that I am sharing with you now. The site shows it as a tree.`,
        tr`The first time, sign in with the Google account this message came to, click “Open files from Drive” and choose this file under “Shared with me”.`,
      ];

const WHAT_TO_DO = {
  writer: tr`Please change the data only on the site, not in the sheet itself: click “Edit”, and then “Save”. Everyone with access will see the changes.`,
  reader: tr`You can look through the whole tree. If you notice a mistake or know something that is missing, write to me and I will add it.`,
};
const forEveryone = tr`If you can edit, please change the data only on the site, not in the sheet itself: click “Edit”, and then “Save”. If you can only view and you notice a mistake, write to me and I will add it.`;

/** One text for everyone it goes to. `roles`: what they can do. */
export function letter(files, roles) {
  const names = files.map(({ name }) => tr`“${name}”`).join(', ');
  const [role, ...others] = unique(roles);
  return [
    [tr`I invite you to our family tree – ${names}:`, siteLink()].join('\n'),
    ...aboutData(files.length > 1),
    others.length ? forEveryone : WHAT_TO_DO[role],
  ].join('\n\n');
}
