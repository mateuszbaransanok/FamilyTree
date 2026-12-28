// Under a field whose value differs between files: a warning together with the values to choose from.
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { sourced } from './labels.js';

/** `options`: [{ attributes, content, note, isChosen }]. It stays a warning after choosing, until the change is saved. */
export const conflictChoice = (label, options) =>
  html`<div class="choose" role="group" aria-label="${label}: values from files">
    <p>
      ${icon('warn')}<span class="open">The data differs. Choose the correct value.</span
      ><span class="done">The data differs. The ticked value will be saved.</span>
    </p>
    ${options.map(
      ({ attributes, content, note, isChosen = false }) =>
        html`<button type="button" class="pill value" ${attributes} aria-pressed="${String(isChosen)}">
          ${icon('check')}<span>${sourced(note, content)}</span>
        </button>`,
    )}
  </div>`;
