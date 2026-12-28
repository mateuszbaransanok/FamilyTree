// A list that drops down from a field while typing. Arrows go through it, Tab goes on to the next field.
import { $$, html } from './dom.js';

const MARGIN = 12;
const MIN_HEIGHT = 120;

export const hintList = html`<ul class="dropdown" data-hints hidden></ul>`;

/** The list ends above the on-screen keyboard, which covers a part of the page without making it smaller. */
function fitAboveKeyboard(list) {
  const { height, offsetTop } = window.visualViewport;
  const room = offsetTop + height - list.getBoundingClientRect().top - MARGIN;
  list.style.setProperty('--room', `${Math.max(room, MIN_HEIGHT)}px`);
}

export function showList(list) {
  list.hidden = false;
  fitAboveKeyboard(list);
}

/**
 * `hide` runs when the focus leaves both the field and the list.
 * An iPhone does not focus a tapped button, so without `onmousedown` the list would be gone before the tap counts.
 */
export function hideOnLeaving(root, list, hide) {
  list.onmousedown = (event) => event.preventDefault();
  root.addEventListener('focusout', ({ relatedTarget }) => {
    if (!root.contains(relatedTarget)) hide();
  });
}

/** Closes the list on leaving and lets the keyboard move in it. `onHide` runs when it closes. Returns a function that closes it. */
export function connectList(root, input, list, onHide = () => {}) {
  const hide = () => {
    onHide();
    list.hidden = true;
  };
  hideOnLeaving(root, list, hide);
  root.addEventListener('keydown', (event) => {
    if (list.hidden) return;
    const stops = [input, ...$$('button', list)];
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const isEnterInField = event.key === 'Enter' && document.activeElement === input;
    if (event.key === 'Escape' || event.key === 'Tab' || isEnterInField) {
      input.focus();
      hide();
      if (event.key === 'Tab') return; // the browser moves on by itself
    } else if (step) stops[stops.indexOf(document.activeElement) + step]?.focus();
    else return;
    event.preventDefault(); // Escape would also close the dialog, and Enter send the form
  });
  return hide;
}
