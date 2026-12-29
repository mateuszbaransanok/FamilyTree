// Which files are open: kept only in the browser.
import { localStore, readJson, writeJson } from '../lib/storage.js';
import { forgetPlaces } from '../map/places.js';
import { forgetLastPlace } from './place.js';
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
