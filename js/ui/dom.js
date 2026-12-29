import { template } from '../i18n/i18n.js';

export class Raw {
  constructor(markup) {
    this.markup = markup;
  }

  toString() {
    return this.markup;
  }
}

const escapeText = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function toMarkup(value) {
  if (value == null || typeof value === 'boolean') return '';
  if (value instanceof Raw) return value.markup;
  return Array.isArray(value) ? value.map(toMarkup).join('') : escapeText(value);
}

/** An HTML template: escapes the inserted values and translates the texts. */
export function html(strings, ...values) {
  const { parts, order } = template(strings);
  const valueAt = (i) => values[order ? order[i] : i];
  return new Raw(parts.map((part, i) => (i ? toMarkup(valueAt(i - 1)) : '') + part).join(''));
}

export function put(el, content) {
  el.innerHTML = toMarkup(content);
  return el;
}

export const $ = (selector, el = document) => el.querySelector(selector);
export const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];

const DOUBLE_CLICK = 500;

/** Draws a part of a form again and leaves the focus in the same place, so that Tab goes on from there. */
export function redraw(el, content) {
  const controls = () => $$('button, input, drop-list', el);
  const at = controls().indexOf(document.activeElement);
  put(el, content);
  if (at >= 0) controls()[at]?.focus();
}

/** A click on a button with a data-name attribute calls `handlers.name(value, button)`. */
export function onButtons(el, handlers) {
  el.onclick = (event) => {
    const button = event.target.closest('button');
    const name = button && Object.keys(handlers).find((key) => key in button.dataset);
    if (name) handlers[name](button.dataset[name], button, event);
  };
}

/** A handler for `onButtons`. One click does nothing, so that nobody leaves a window by accident; Enter on the keyboard is enough. Clicks are counted here, because not every phone reports a double tap. */
export function onDoubleClick(run) {
  let last = { value: null, time: 0 };
  return (value, _, { detail, timeStamp }) => {
    const isSecond = last.value === value && timeStamp - last.time < DOUBLE_CLICK;
    last = { value, time: timeStamp };
    if (isSecond || detail === 0) run(value);
  };
}

/** On a phone, just placing the cursor would open the keyboard. */
export const focusWithMouse = (input) => {
  if (matchMedia('(hover: hover)').matches) input.focus();
};
