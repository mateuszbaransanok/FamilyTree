// The windows opened from the top bar.
import { filesDialog } from '../files/files-dialog.js';
import { mapDialog } from '../map/map-dialog.js';
import { pictureDialog } from '../picture/picture-dialog.js';
import { statsDialog } from '../stats/stats-dialog.js';
import { closeWindow } from '../ui/dialog.js';
import { infoDialog } from './info-dialog.js';
import { visit } from './visits.js';

/** `state`: what the window showed before. Files are managed outside edit mode, the others only need the open card to be right. */
export function connectWindows(app) {
  const onStep = (change) => visit(app, change);
  const onPerson = (id) =>
    onStep(() => {
      closeWindow();
      return app.leaving(() => app.goTo(id));
    });
  /** The map, the statistics and the picture are about the same people as the tree behind them. */
  const about = () => ({
    filter: app.tree.filter,
    onFilter: (filter) => app.tree.setFilter(filter),
    onPerson,
  });
  const windows = {
    files: () => app.outsideEdit(() => onStep(() => filesDialog(app))),
    map: (state) => app.leaving(() => onStep(() => mapDialog(app.ix, { state, ...about() }))),
    stats: (state) => app.leaving(() => onStep(() => statsDialog(app.ix, { state, ...about(), onStep }))),
    picture: (state) => app.leaving(() => onStep(() => pictureDialog(app.tree, { state, ...about() }))),
  };
  /** Any other name is a tab of the help window. */
  app.showWindow = (name, state) => (windows[name] ? windows[name](state) : onStep(() => infoDialog(name)));
}
