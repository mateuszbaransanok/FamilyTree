import { tr } from '../i18n/i18n.js';
import { emailText } from '../lib/text.js';
import { html } from './dom.js';

const SEX_OPTIONS = [
  ['F', tr`Female`],
  ['M', tr`Male`],
  ['', tr`Not given`],
];

/** For an address the field is a plain one with the keyboard for addresses, because in a field of the `email` type the code does not see the spaces typed at its ends, and could not take them away. */
const emailAttributes = html`inputmode="email" autocapitalize="off" spellcheck="false"`;

export const textField = (name, label, value = '', { hint = '', type = 'text' } = {}) =>
  html`<label
    >${label}<input
      name="${name}"
      type="${type === 'email' ? 'text' : type}"
      ${type === 'email' && emailAttributes}
      value="${value}"
      maxlength="120"
      autocomplete="off"
      placeholder="${hint}"
  /></label>`;

/** Takes out of the field what an address cannot have, at once, so that it never shows. The cursor stays where it was. */
export function keepEmailText(input) {
  const text = emailText(input.value);
  if (text === input.value) return;
  const at = emailText(input.value.slice(0, input.selectionStart ?? input.value.length)).length;
  input.value = text;
  input.setSelectionRange(at, at);
}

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
