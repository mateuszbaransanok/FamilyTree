import { App } from './app/app.js';
import { connectPageLinks } from './app/info-dialog.js';
import { connectPreferences } from './app/preferences.js';
import { saveView } from './app/remembered-view.js';
import { changeCount } from './person/commit.js';
import { $ } from './ui/dom.js';
import { showFailure } from './ui/feedback.js';
import { connectFormKeys } from './ui/form-keys.js';

$('#fonts').media = 'all';
const root = $('#app');
const app = new App(root);
connectPreferences(root, () => app.leaveEdit());
connectPageLinks();
connectFormKeys();

// Errors that nothing else has caught, so that no click fails without a word.
addEventListener('unhandledrejection', ({ reason }) => showFailure(reason));

// A phone may close a page in the background without a word, so the view is saved as soon as it is hidden.
addEventListener('pagehide', () => saveView(app));
document.addEventListener('visibilitychange', () => document.hidden && saveView(app));

addEventListener('keydown', (event) => {
  const isElsewhere = $('dialog[open]') || event.target.closest('input,textarea,select');
  if (!app.tree || event.defaultPrevented || isElsewhere) return;
  if (event.key === '/') {
    event.preventDefault();
    $('.find input').focus();
  }
  if (event.key === 'Escape' && !app.panel.hidden) app.leaving(() => app.closePanel({ force: true }));
});
addEventListener('beforeunload', (event) => {
  if (app.isEditing && changeCount(app)) event.preventDefault();
});

await app.run();
