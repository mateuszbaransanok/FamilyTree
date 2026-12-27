// The last view of the tree, kept in the browser: the kind of chart, collapsed branches, zoom, position, the open card and window.
import { readJson, writeJson } from '../lib/storage.js';
import { openWindow } from '../ui/dialog.js';
import { drawSavedView, viewOf } from '../tree/saved-view.js';

const VIEW_KEY = 'familytree-last-view';

export const forgetView = () => localStorage.removeItem(VIEW_KEY);

/** The files are saved too, because the same ID can be someone else in another tree. */
export function saveView({ tree, store, selected, isCardClosed }) {
  if (!tree?.layout?.nodes.length) return;
  writeJson(localStorage, VIEW_KEY, {
    files: store.visibleIds,
    selected,
    isCardClosed,
    window: openWindow(),
    ...viewOf(tree),
  });
}

/** What was saved about the open files. */
function savedView({ store }) {
  const saved = readJson(localStorage, VIEW_KEY);
  return saved && String(saved.files) === String(store.visibleIds) ? saved : null;
}

/** Opens the window that was open before the page was refreshed. */
export function reopenWindow(app) {
  const name = app.tree && savedView(app)?.window;
  if (name && !openWindow()) app.showWindow(name);
}

/** Returns false when there is nothing saved about these files. */
export function restoreView(app) {
  const saved = savedView(app);
  if (!saved) return false;
  // The card first, because it takes some room from the tree. On a phone it would cover the tree, so it stays closed.
  if (app.isWide && !saved.isCardClosed) app.select(app.current(saved.selected) || app.home);
  else app.closePanel({ force: app.isWide });
  drawSavedView(app.tree, saved);
  app.drawViewControls();
  return true;
}
