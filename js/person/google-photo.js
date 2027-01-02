// A card with a Google account may take the picture of that account as its photo. Google describes the accounts a file
// is shared with, with their pictures, to those who may see the sharing of the file: usually the editors.
import { listAccess } from '../google/sharing.js';
import { PHOTO_SIDE, photoUrl, squarePhoto, toDataUrl } from '../ui/images.js';

const found = new Map(); // address → the photo made from their picture, '' when there is none

/** An account without a picture of its own has Google's grey figure, which is no photo of the person. */
const isOwn = (link) => !!link && !link.includes('/default-user');

/** Google gives the size at the end of the address. */
const sized = (link) => `${link.replace(/=s\d+(-c)?$/, '')}=s${PHOTO_SIDE}-c`;

async function lookUp({ store: { drive } }, email, files) {
  for (const file of files) {
    try {
      const entry = (await listAccess(drive, file)).find(
        (x) => x.email.toLowerCase() === email && isOwn(x.photo),
      );
      if (entry) return await toDataUrl(await squarePhoto(sized(entry.photo)));
    } catch (error) {
      console.warn(error);
    }
  }
  return '';
}

/** The photo made from the Google picture of `email`, or '' when there is none or nobody may see it. */
export async function googlePhoto(app, email, files) {
  const key = email.trim().toLowerCase();
  if (!key || !files.length) return '';
  if (!found.has(key)) found.set(key, lookUp(app, key, files));
  return found.get(key);
}

/** Shows the button with the picture when it differs from `current()`. */
export async function offerGooglePhoto(button, app, { email, files, current }) {
  button.hidden = true;
  const photo = await googlePhoto(app, email, files).catch(() => '');
  if (!photo || photo === current()) return '';
  button.querySelector('img').src = photoUrl(photo);
  button.hidden = false;
  return photo;
}
