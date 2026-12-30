// Which files are open: kept only in the browser.
import { tr } from '../i18n/i18n.js';
import { localStore, readJson, writeJson } from '../lib/storage.js';
import { forgetPlaces } from '../map/places.js';
import { forgetLastPlace } from './place.js';
import { confirmDialog } from '../ui/dialog.js';
import { bold, html } from '../ui/dom.js';
import { forgetVisits } from './visits.js';

const LAST_KEY = 'familytree-recent-files';

export function rememberFiles({ ids, hidden }) {
  writeJson(localStore, LAST_KEY, { ids, hidden: [...hidden] });
}

export function forgetFiles() {
  localStore.removeItem(LAST_KEY);
}

/** The files opened last, in the same order. */
export function filesToOpen() {
  const { ids = [], hidden = [] } = readJson(localStore, LAST_KEY) || {};
  return { ids, hidden };
}

/** Only the theme, the width, the language and the kind of map survive signing out. */
export function forgetEverything() {
  forgetFiles();
  forgetPlaces();
  forgetLastPlace();
  forgetVisits();
}

/** Signing out forgets the open files, see forgetFiles. */
export const confirmSignOut = (email) =>
  confirmDialog(
    tr`Sign out?`,
    html`<p>Signed in as ${bold(email)}.</p>
      <p class="muted">
        The site will forget your open files and their order, so you will choose them again next time. The
        files stay on Drive.
      </p>`,
    tr`Sign out`,
    { kind: 'primary' },
  );
