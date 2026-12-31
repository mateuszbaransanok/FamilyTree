import { renderCard } from './card.js';
import { draftOf } from './draft.js';
import { renderEdit } from './edit.js';
import { renderNew } from './new-card.js';
import { $ } from '../ui/dom.js';

/** While editing, also people who may not be edited get the form, with nothing in it to change. */
export function renderPanel(el, app, id) {
  el.classList.toggle('editing', app.isEditing);
  if (app.draft?.isNew) renderNew(el, app);
  else if (app.isEditing) {
    draftOf(app, id);
    renderEdit(el, app, { isLocked: !app.access.editable.has(id) });
  } else renderCard(el, app, id);
}

/** From the keyboard, or from card to card, the focus goes along. Otherwise Tab would first pass every person in the tree. */
export function focusGoesAlong(panel) {
  const focused = document.activeElement;
  return panel.contains(focused) || !!(focused?.closest('.tree') && focused.matches(':focus-visible'));
}

export function focusCard(panel) {
  const heading = $('h2', panel);
  if (!heading) return;
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
}

/** Back to the person in the tree once their card closes. */
export const focusPerson = (id) =>
  ($(`.tree [data-person="${CSS.escape(id)}"]`) ?? $('.tree'))?.focus({ preventScroll: true });
