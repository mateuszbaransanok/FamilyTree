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

/** `entries`: pairs of [value, label]. */
const switchOptions = (name, entries, selected) =>
  entries.map(
    ([value, text]) =>
      html`<label
        ><input
          type="radio"
          name="${name}"
          value="${value}"
          ${selected === value && html`checked`}
        />${text}</label
      >`,
  );

/** One of two or three options, all in sight. */
const switchField = (name, label, entries, selected) =>
  html`<fieldset>
    <legend>${label}</legend>
    <div class="seg pickone">${switchOptions(name, entries, selected)}</div>
  </fieldset>`;

/** The same in a line with something else, which says what it is about. */
export const smallSwitch = (name, label, entries, selected) =>
  html`<fieldset class="small-switch" aria-label="${label}">
    <div class="seg pickone">${switchOptions(name, entries, selected)}</div>
  </fieldset>`;

export const sexField = (selected = '') => switchField('sex', tr`Sex`, SEX_OPTIONS, selected);

/** A checkbox with a title and, when there is one, a small note below it. */
export const checkField = (name, value, title, note = '', { checked = false, disabled = false } = {}) =>
  html`<label class="check"
    ><input
      type="checkbox"
      name="${name}"
      value="${value}"
      ${checked && html`checked`}
      ${disabled && html`disabled`}
    /><span>${title}${note && html`<small>${note}</small>`}</span></label
  >`;

/** The end of a form: a line for an error, “Cancel” and the action. `name`: the action button gets data-name. */
export const formEnd = (action, { name = '', disabled = false, hasError = true } = {}) =>
  html`${hasError && html`<p class="err" role="alert" hidden></p>`}
    <div class="actions">
      <button type="button" class="btn" data-close>Cancel</button>
      <button class="btn primary" ${name && `data-${name}`} ${disabled && html`disabled`}>${action}</button>
    </div>`;

/** For a <drop-list>. `entries`: pairs of [value, label]. */
export const selectOptions = (entries, selected) =>
  entries.map(
    ([value, label]) =>
      html`<option value="${value}" ${value === selected && html`selected`}>${label}</option>`,
  );
