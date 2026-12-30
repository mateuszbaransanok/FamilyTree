// A list that drops down from a field while typing. Arrows and Tab go through it, and Tab after the last one to the next field.
import { tr } from '../i18n/i18n.js';
import { $, $$, html, onButtons, put } from './dom.js';

const MARGIN = 12;
const MIN_HEIGHT = 120;
let lastId = 0;

export const hintList = html`<ul class="dropdown" data-hints hidden></ul>`;

/** The list ends above the on-screen keyboard, which covers a part of the page without making it smaller. */
function fitAboveKeyboard(list) {
  const { height, offsetTop } = window.visualViewport;
  const room = offsetTop + height - list.getBoundingClientRect().top - MARGIN;
  list.style.setProperty('--room', `${Math.max(room, MIN_HEIGHT)}px`);
}

function showList(list) {
  list.hidden = false;
  fitAboveKeyboard(list);
}

/** A screen reader learns from the field whether the list is open, and hears how many were found. */
function describeList(input, list, count) {
  input.ariaExpanded = String(!list.hidden);
  const status = list.nextElementSibling;
  if (status?.matches('.found')) status.textContent = list.hidden ? '' : tr`Found: ${count}`;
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
function connectList(root, input, list, onHide = () => {}) {
  const hide = () => {
    onHide();
    list.hidden = true;
    describeList(input, list, 0);
  };
  hideOnLeaving(root, list, hide);
  root.addEventListener('keydown', (event) => {
    if (list.hidden || event.defaultPrevented) return;
    const stops = [input, ...$$('button', list)];
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const isEnterInField = event.key === 'Enter' && document.activeElement === input;
    if (event.key === 'Tab') return; // the browser goes through the buttons, and the list closes once the focus leaves it
    if (event.key === 'Escape' || isEnterInField) {
      input.focus();
      hide();
    } else if (step) stops[stops.indexOf(document.activeElement) + step]?.focus();
    else return;
    event.preventDefault(); // Escape would also close the dialog, and Enter send the form
  });
  return hide;
}

/**
 * Suggestions in the list next to the field in `root`. `find(text)`: what to suggest, `most`: how many of them to show,
 * with the number of the others below, `contentOf(hint)`: how it looks,
 * `extra(text, hints)`: something below them, `onPick`: gets the chosen one, `onHide`: runs when the list closes,
 * `isEnterPicking`: Enter in the field chooses the first one, `handlers`: other buttons of the list.
 * Returns the field, the list and functions that show and close the list.
 */
export function connectHints(root, options) {
  const { find, most = Infinity, contentOf, extra = () => '' } = options;
  const { onPick, onHide, isEnterPicking, handlers = {} } = options;
  const input = $('input', root);
  const list = $('.dropdown', root);
  list.id ||= `hints-${(lastId += 1)}`;
  input.role = 'combobox';
  input.ariaAutoComplete = 'list';
  input.ariaExpanded = 'false';
  input.setAttribute('aria-controls', list.id);
  list.insertAdjacentHTML('afterend', '<span class="found sr-only" role="status"></span>');
  let hints = [];
  const show = () => {
    hints = find(input.value);
    const below = extra(input.value, hints);
    const row = (hint, i) =>
      html`<li><button type="button" class="chip" data-hint="${i}">${contentOf(hint)}</button></li>`;
    const others = hints.length - most;
    const rest = others > 0 && html`<li class="muted">And others: ${others}. Type more to find them.</li>`;
    put(list, [hints.slice(0, most).map(row), rest, below]);
    if (hints.length || below) {
      showList(list);
      describeList(input, list, hints.length);
    } else hide();
  };
  if (isEnterPicking)
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      if (list.hidden) show();
      else $('button', list)?.click();
    });
  const hide = connectList(root, input, list, onHide);
  input.addEventListener('input', show);
  /** The clicked button may be about to go, and losing the focus closes the list. */
  const fromField = (run) => (value) => {
    input.focus();
    run(value);
  };
  onButtons(list, {
    hint: fromField((i) => {
      hide();
      onPick(hints[i]);
    }),
    ...Object.fromEntries(Object.entries(handlers).map(([name, run]) => [name, fromField(run)])),
  });
  return { input, list, show, hide };
}
