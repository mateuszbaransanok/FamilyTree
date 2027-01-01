import { App } from './app/app.js';
import { connectPageLinks } from './app/info-dialog.js';
import { connectPreferences } from './app/preferences.js';
import { connectVisits } from './app/visits.js';
import { followWindows } from './app/windows.js';
import { saveLastPlace } from './app/place.js';
import { keepUnsavedNow } from './app/unsaved.js';
import { changeCount } from './person/commit.js';
import { $ } from './ui/dom.js';
import { defineDropList } from './ui/drop-list.js';
import { showFailure } from './ui/feedback.js';
import { connectFormKeys } from './ui/form-keys.js';
import { defineHelpTip } from './ui/help-tip.js';

$('#fonts').media = 'all';
defineDropList();
defineHelpTip();
const root = $('#app');
const app = new App(root);
connectPreferences(root, () => app.leaveEdit());
connectPageLinks();
connectVisits(app);
followWindows(app);
connectFormKeys();

// Errors that nothing else has caught, so that no click fails without a word.
addEventListener('unhandledrejection', ({ reason }) => showFailure(reason));

// A phone may close a page in the background without a word, so the view and the unsaved changes are kept as soon as it is hidden.
const keepAll = () => {
  saveLastPlace(app);
  keepUnsavedNow();
};
addEventListener('pagehide', keepAll);
document.addEventListener('visibilitychange', () => document.hidden && keepAll());

addEventListener('keydown', (event) => {
  const isElsewhere = $('dialog[open]') || event.target.closest('input,textarea,drop-list');
  if (!app.tree || event.defaultPrevented || isElsewhere) return;
  if (event.key === '/') {
    event.preventDefault();
    $('.find input').focus();
  }
  if (event.key === 'Escape' && !app.panel.hidden) app.leaving(() => app.closeCard());
});
addEventListener('beforeunload', (event) => {
  if (app.isEditing && changeCount(app)) event.preventDefault();
});

await app.run();
