// The windows opened from the top bar.
import { filesDialog } from '../files/files-dialog.js';
import { mapDialog } from '../map/map-dialog.js';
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
  const windows = {
    files: () => app.outsideEdit(() => onStep(() => filesDialog(app))),
    map: (state) => app.leaving(() => onStep(() => mapDialog(app.ix, { state, onPerson }))),
    stats: (state) => app.leaving(() => onStep(() => statsDialog(app.ix, { state, onPerson, onStep }))),
  };
  /** Any other name is a tab of the help window. */
  app.showWindow = (name, state) => (windows[name] ? windows[name](state) : onStep(() => infoDialog(name)));
}
