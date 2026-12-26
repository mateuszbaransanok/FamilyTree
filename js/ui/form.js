import { tr } from '../i18n/i18n.js';
import { html } from './dom.js';

const SEX_OPTIONS = [
  ['F', tr`Female`],
  ['M', tr`Male`],
  ['', tr`Not given`],
];

export const textField = (name, label, value = '', { hint = '', type = 'text' } = {}) =>
  html`<label
    >${label}<input
      name="${name}"
      type="${type}"
      value="${value}"
      maxlength="120"
      autocomplete="off"
      placeholder="${hint}"
  /></label>`;

export const sexField = (selected = '') =>
  html`<fieldset>
    <legend>Sex</legend>
    <div class="seg pickone">
      ${SEX_OPTIONS.map(
        ([value, label]) =>
          html`<label
            ><input
              type="radio"
              name="sex"
              value="${value}"
              ${selected === value && html`checked`}
            />${label}</label
          >`,
      )}
    </div>
  </fieldset>`;

/** `entries`: pairs of [value, label]. */
export const selectOptions = (entries, selected) =>
  entries.map(
    ([value, label]) =>
      html`<option value="${value}" ${value === selected && html`selected`}>${label}</option>`,
  );
