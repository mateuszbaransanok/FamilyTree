// Which files are open: kept in the browser and in the page address.
import { idsFromLink, treePath } from '../files/links.js';
import { readJson, writeJson } from '../lib/storage.js';
import { forgetChoice } from '../map/map-choice.js';
import { forgetPlaces } from '../map/places.js';
import { forgetView } from './remembered-view.js';

const LAST_KEY = 'familytree-recent-files';

/** The address has only the visible files, so a link copied from it opens what is on screen. */
export function rememberFiles({ ids, hidden, visibleIds }) {
  writeJson(localStorage, LAST_KEY, { ids, hidden: [...hidden] });
  history.replaceState(null, '', treePath(visibleIds));
}

export function forgetFiles() {
  localStorage.removeItem(LAST_KEY);
  history.replaceState(null, '', location.pathname);
}

/** Files from the link or the last ones opened. A remembered set keeps its order, a new one is sorted automatically. */
export function filesToOpen() {
  const fromLink = idsFromLink();
  const { ids: last = [], hidden: lastHidden = [] } = readJson(localStorage, LAST_KEY) || {};
  const isKnown = fromLink.every((id) => last.includes(id));
  return {
    ids: isKnown ? last : fromLink,
    hidden: isKnown ? lastHidden.filter((id) => !fromLink.includes(id)) : [],
    fromLink,
    isKnown,
    keepOrder: isKnown && last.length > 1,
  };
}

/**
 * Only the theme, the language and the kind of map survive signing out.
 * A link not opened here yet also stays in the address, because someone may be changing to the account it was shared with.
 */
export function forgetEverything() {
  const { fromLink, isKnown } = filesToOpen();
  forgetFiles();
  forgetPlaces();
  forgetChoice();
  forgetView();
  if (!isKnown) history.replaceState(null, '', treePath(fromLink));
}
