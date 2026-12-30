// Under a field whose value differs between files: a warning together with the values to choose from.
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { sourced } from './labels.js';

/** `options`: [{ attributes, content, note, isChosen }]. It stays a warning after choosing, until the change is saved. The chosen value shows by a thicker edge. */
export const conflictChoice = (
  label,
  options,
  {
    open = tr`The data differs. Choose the correct value.`,
    done = tr`The data differs. The chosen value will be saved.`,
  } = {},
) =>
  html`<div class="choose" role="group" aria-label="${label}: values from files">
    <p>${icon('warn')}<span class="open">${open}</span><span class="done">${done}</span></p>
    ${options.map(
      ({ attributes, content, note, isChosen = false }) =>
        html`<button type="button" class="pill value" ${attributes} aria-pressed="${String(isChosen)}">
          <span>${sourced(note, content)}</span>
        </button>`,
    )}
  </div>`;
