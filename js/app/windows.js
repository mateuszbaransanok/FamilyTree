// The windows opened from the top bar.
import { filesDialog } from '../files/files-dialog.js';
import { mapDialog } from '../map/map-dialog.js';
import { pictureDialog } from '../picture/picture-dialog.js';
import { statsDialog } from '../stats/stats-dialog.js';
import { closeWindow } from '../ui/dialog.js';
import { $ } from '../ui/dom.js';
import { infoDialog } from './info-dialog.js';
import { visit } from './visits.js';

/** `state`: what the window showed before. Files are managed outside edit mode, the others only need the open card to be right. */
export function connectWindows(app) {
  const onStep = (change) => visit(app, change);
  const onPerson = (id) =>
    onStep(() => {
      closeWindow();
      app.tree.showFilter(); // before moving to the person, while the window tells that it has closed only later
      return app.leaving(() => app.goTo(id));
    });
  /** The map, the statistics and the picture are about the same people as the tree behind them, which follows once they are closed. */
  const about = () => ({
    filter: app.tree.filter,
    onFilter: (filter) => app.tree.setFilter(filter, { isLater: true }),
    onPerson,
  });
  const windows = {
    files: () => app.outsideEdit(() => onStep(() => filesDialog(app))),
    map: (state) => app.leaving(() => onStep(() => mapDialog(app.ix, { state, ...about() }))),
    stats: (state) =>
      app.leaving(() =>
        onStep(() => statsDialog(app.ix, { state, ...about(), onStep, conflicts: app.live?.conflicts })),
      ),
    picture: (state) => app.leaving(() => onStep(() => pictureDialog(app.tree, { state, ...about() }))),
  };
  /** Any other name is a tab of the help window. */
  app.showWindow = (name, state) => (windows[name] ? windows[name](state) : onStep(() => infoDialog(name)));
}

/** The tree waits with a filter chosen in a window until nothing covers it any more. */
export function followWindows(app) {
  document.addEventListener('close', () => $('dialog[open]') || app.tree?.showFilter(), true); // it does not bubble
}
