// Top right corner of the tree: turns editing on and saves the changes to all people at once.
import { lockedFiles, unlockEditing } from '../files/unlock-editing.js';
import { tr } from '../i18n/i18n.js';
import { changeCount } from '../person/commit.js';
import { isDirty } from '../person/draft.js';
import { newPersonDialog } from '../person/new-person.js';
import { html, onButtons, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';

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

const editingBar = (count, canRedo) =>
  html`<div class="floating toolbar" role="toolbar" aria-label="Tree editing">
    <button class="icon" data-add-person aria-label="Add a person" title="Add a person">
      ${icon('addPerson')}
    </button>
    ${historyButton('undo', tr`Undo last change`, count > 0)} ${historyButton('redo', tr`Redo`, canRedo)}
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
    undo: () => busy(null, () => app.undoEdit()),
    redo: () => busy(null, () => app.redoEdit()),
    cancel: () => app.leaveEdit(),
    save: () => busy(null, () => app.save()),
  });
}

export function drawEditBar(el, app) {
  const count = changeCount(app);
  const canRedo = app.store.undone.length > 0 && !isDirty(app);
  const state = app.isEditing ? `${count} ${canRedo}` : 'off';
  el.hidden = !canEditAnyone(app) && !lockedFiles(app.data).length;
  // The buttons stay in place while nothing changes, so that a click made while typing is not lost.
  if (el.dataset.state === state) return;
  el.dataset.state = state;
  put(el, app.isEditing ? editingBar(count, canRedo) : startButton);
}
