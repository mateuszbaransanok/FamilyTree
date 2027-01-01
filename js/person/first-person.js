// The first person in an empty tree: whoever is signed in. There is no tree yet to open their card in, so the form is in a window.
import { tr } from '../i18n/i18n.js';
import { messageOf } from '../lib/errors.js';
import { dialog } from '../ui/dialog.js';
import { $, focusWithMouse, html, onButtons } from '../ui/dom.js';
import { busy, showError } from '../ui/feedback.js';
import { formEnd } from '../ui/form.js';
import { typedDateTexts } from './age-check.js';
import { blankPerson } from './draft.js';
import { personFields, personHeader } from './person-fields.js';
import { personForm } from './person-form.js';
import { addedPhotos, readPersonForm } from './validate.js';

/** `onDone` gets the person. */
export function firstPersonDialog(app, onDone) {
  const state = { ...blankPerson(), filled: { last_name: '' } };
  const el = dialog(
    html`<h2>Start with yourself</h2>
      <form novalidate>
        <div class="fields">${personHeader(state, html`<h3 data-name>New person</h3>`)}</div>
        ${personFields(app, state, { hasAccount: false })}
        <div class="form-end">${formEnd(tr`Add`)}</div>
      </form>`,
    { className: 'wide' },
  );
  const form = $('form', el);
  const fields = personForm(el, app, state, {
    isNew: true,
    files: () => [],
    dateTexts: () => typedDateTexts(state.values),
  });
  onButtons(el, { gravePin: fields.openGraveMap, removePhoto: fields.removePhoto });
  form.onsubmit = (event) => {
    event.preventDefault();
    let person;
    try {
      person = readPersonForm(state.values, state);
    } catch (error) {
      showError(el, messageOf(error), form.elements[error.field]);
      return;
    }
    busy(event.submitter, async () => {
      await onDone({ ...person, ...addedPhotos(state.newPhotos, person) });
      el.close();
    });
  };
  focusWithMouse(form.elements.first_name);
}
