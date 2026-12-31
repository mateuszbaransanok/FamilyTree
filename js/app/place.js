// What is on the screen: the kind of chart, collapsed branches, zoom, position, the open card and window.
// The last one is kept in the browser, so that the page looks the same after it is refreshed.
import { localStore, readJson, writeJson } from '../lib/storage.js';
import { drawSavedView, viewOf } from '../tree/saved-view.js';
import { closeWindow, openWindow } from '../ui/dialog.js';

const LAST_KEY = 'familytree-last-view';

export const forgetLastPlace = () => localStore.removeItem(LAST_KEY);

/** Null when there is no tree. */
export function placeOf({ tree, store, panel }) {
  if (!tree?.layout?.nodes.length) return null;
  return {
    files: store.ids,
    selected: tree.selected,
    hasCard: !panel.hidden,
    scroll: panel.scrollTop,
    window: openWindow(),
    ...viewOf(tree),
  };
}

/** The card first, because it takes some room from the tree. */
function showView(app, place) {
  const selected = app.current(place.selected);
  if (selected && place.hasCard) app.select(selected, { isBack: true });
  else {
    app.closePanel({ force: true });
    app.tree.select(selected);
  }
  drawSavedView(app.tree, place);
  app.drawViewControls();
  app.panel.scrollTop = place.scroll;
}

export async function showPlace(app, place) {
  closeWindow();
  showView(app, place);
  if (place.window) await app.showWindow(place.window.name, place.window.state);
}

export function saveLastPlace(app) {
  const place = placeOf(app);
  if (place) writeJson(localStore, LAST_KEY, place);
}

/** What was saved about the open files. */
function lastPlace({ store }) {
  const place = readJson(localStore, LAST_KEY);
  return place && String(place.files) === String(store.ids) ? place : null;
}

/** Returns false when there is nothing saved about these files. */
export function restoreView(app) {
  const place = lastPlace(app);
  if (place) showView(app, place);
  return !!place;
}

/** Opens the window that was open before the page was refreshed. */
export function reopenWindow(app) {
  const last = app.tree && lastPlace(app)?.window;
  if (last?.name && !openWindow()) app.showWindow(last.name, last.state);
}
