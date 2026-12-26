import { renderCard } from './card.js';
import { draftOf } from './draft.js';
import { renderEdit } from './edit.js';

export function renderPanel(el, app, id) {
  const isEditing = app.isEditing && app.access.editable.has(id);
  el.classList.toggle('editing', isEditing);
  if (isEditing) {
    draftOf(app, id);
    renderEdit(el, app);
  } else renderCard(el, app, id);
}
