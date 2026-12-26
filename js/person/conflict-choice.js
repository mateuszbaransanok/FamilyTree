// The box under a field whose value differs between files: a warning together with the values to choose from.
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

/** `options`: [{ attributes, content, note, isChosen }]. It stays a warning after choosing, until the change is saved. */
export const conflictChoice = (label, options) =>
  html`<div class="choose" role="group" aria-label="${label}: values from files">
    <p>
      ${icon('warn')}<span class="open">The data differs. Choose the correct value.</span
      ><span class="done">The data differs. The ticked value will be saved.</span>
    </p>
    ${options.map(
      ({ attributes, content, note, isChosen = false }) =>
        html`<button type="button" ${attributes} aria-pressed="${String(isChosen)}">
          <i>${icon('check')}</i><span>${content}<small>${note}</small></span>
        </button>`,
    )}
  </div>`;
