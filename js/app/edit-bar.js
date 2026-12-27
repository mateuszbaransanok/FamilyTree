// Top right corner of the tree: turns editing on and saves the changes to all people at once.
import { lockedFiles, unlockEditing } from '../files/unlock-editing.js';
import { tr } from '../i18n/i18n.js';
import { changeCount } from '../person/commit.js';
import { newPersonDialog } from '../person/new-person.js';
import { html, onButtons, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';
import { redo, undo } from './undo.js';

const startButton = html`<button
  class="floating floating-button"
  data-start
  aria-label="Edit"
  title="Turn on tree editing"
>
  ${icon('edit')}<span class="label">Edit</span>
</button>`;

const historyButton = (name, label, isActive) =>
  html`<button
    class="icon"
    data-${name}
    aria-label="${label}"
    title="${label}"
    ${!isActive && html`disabled`}
  >
    ${icon(name)}
  </button>`;

const editingBar = (count, canUndo, canRedo) =>
  html`<div class="floating toolbar" role="toolbar" aria-label="Tree editing">
    <button class="icon" data-add-person aria-label="Add a person" title="Add a person">
      ${icon('addPerson')}
    </button>
    ${historyButton('undo', tr`Undo last change`, canUndo)} ${historyButton('redo', tr`Redo`, canRedo)}
    <button data-cancel>${count ? tr`Cancel` : tr`Done`}</button>
    <button class="primary" data-save title="Save all changes" ${!count && html`disabled`}>
      Save${count > 0 && ` (${count})`}
    </button>
  </div>`;

const canEditAnyone = (app) => app.access.editable.size > 0;

async function startEdit(app) {
  if (canEditAnyone(app) || (await unlockEditing(app, lockedFiles(app.data)))) app.startEdit();
}

export function connectEditBar(el, app) {
  onButtons(el, {
    start: () => busy(null, () => startEdit(app)),
    addPerson: () => app.leaving(() => newPersonDialog(app)),
    undo: () => busy(null, () => undo(app)),
    redo: () => busy(null, () => redo(app)),
    cancel: () => app.leaveEdit(),
    save: () => busy(null, () => app.save()),
  });
}

export function drawEditBar(el, app) {
  const count = changeCount(app);
  const [canUndo, canRedo] = [app.history?.past, app.history?.future].map((states) => states?.length > 0);
  const state = app.isEditing ? `${count} ${canUndo} ${canRedo}` : 'off';
  el.hidden = !canEditAnyone(app) && !lockedFiles(app.data).length;
  // The buttons stay in place while nothing changes, so that a click made while typing is not lost.
  if (el.dataset.state === state) return;
  el.dataset.state = state;
  put(el, app.isEditing ? editingBar(count, canUndo, canRedo) : startButton);
}
