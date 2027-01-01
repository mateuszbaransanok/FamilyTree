import { tr } from '../i18n/i18n.js';
import { $, $$, html, put } from './dom.js';
import { icon } from './icons.js';

/** What is typed and chosen in the forms of a window, as one text to compare. */
const formState = (el) =>
  JSON.stringify(
    $$('form', el).map((form) => [
      ...[...form.elements].map((field) =>
        ['checkbox', 'radio'].includes(field.type) ? field.checked : (field.value ?? ''),
      ),
      ...$$('drop-list', form).map((list) => list.value),
    ]),
  );

const askToDiscard = () =>
  confirmDialog(tr`Discard changes?`, tr`What you entered here will be lost.`, tr`Discard changes`);

const crossButton = html`<button class="icon close" data-close aria-label="Close">${icon('close')}</button>`;

/** `name`: a window that opens again after the page is refreshed or on the way back, `stateOf`: tells what it shows, `isUnsaved`: whether closing would lose something, instead of comparing the forms, `askToLeave`: the question before closing then, when the usual one does not fit. `content`: a heading and what goes below it. Only the part below scrolls, so its scrollbar never reaches the title and the cross. Every window has the cross. One to look at, or where every click works at once, has only actions below; a form or a question has “Cancel” and an action. */
export function dialog(
  content,
  { className = '', name = '', stateOf, isUnsaved, askToLeave = askToDiscard } = {},
) {
  const el = document.createElement('dialog');
  el.className = className;
  el.dataset.window = name;
  el.stateOf = stateOf;
  put(el, content);
  const [, ...rest] = el.children;
  const body = document.createElement('div');
  body.className = 'dialog-body';
  body.append(...rest);
  el.append(body);
  const cross = document.createElement('template');
  put(cross, crossButton);
  el.prepend(cross.content);
  // A form that is not as it was at the start asks before Escape, the cross or “Cancel” throw that away. An empty or untouched one
  // closes at once. Sending it closes the window in code, without asking. The start is taken once the opener has filled it in.
  let start = null;
  let isTouched = false; // also by hand, because some fields are filled in later by code
  setTimeout(() => (start = formState(el)));
  const touch = ({ target }) => (isTouched ||= !!target.closest?.('form'));
  el.addEventListener('input', touch);
  el.addEventListener('change', touch);
  const isChanged = () => (isUnsaved ? isUnsaved() : isTouched && formState(el) !== start);
  const close = async () => {
    if (isChanged() && !(await askToLeave())) return;
    el.close();
  };
  el.addEventListener('cancel', (event) => {
    if (!isChanged()) return;
    event.preventDefault();
    close();
  });
  el.addEventListener('click', (event) => event.target.closest('[data-close]') && close());
  el.addEventListener('close', () => el.remove());
  document.body.append(el);
  el.showModal();
  // Not the first field, because on a phone that would open the keyboard at once.
  const heading = $('h2', el);
  heading.tabIndex = -1;
  heading.focus();
  return el;
}

const namedWindow = () => $('dialog[open]:not([data-window=""])');

/** The name of the open window and what it shows: { name, state }. */
export function openWindow() {
  const el = namedWindow();
  return el && { name: el.dataset.window, state: el.stateOf?.() };
}
export const closeWindow = () => namedWindow()?.close();

/** Hides open dialogs while `fn` runs, because they lie above the whole page and would cover the Google window. */
export async function withoutDialogs(fn) {
  const open = $$('dialog[open]');
  open.forEach((el) => el.remove());
  try {
    return await fn();
  } finally {
    open.forEach((el) => {
      el.removeAttribute('open');
      document.body.append(el);
      el.showModal();
    });
  }
}

/**
 * The answer of a window: a click on a button with one of the data names in `answers` closes it with that answer, or with what the
 * function there returns for the button. Closing it any other way gives `otherwise`.
 */
export const answerOf = (el, answers, otherwise = null) =>
  new Promise((resolve) => {
    let answer = otherwise;
    let isAnswering = false;
    el.addEventListener('click', async ({ target }) => {
      const button = target.closest('button');
      const name = button && Object.keys(answers).find((key) => key in button.dataset);
      if (!name || isAnswering) return;
      isAnswering = true;
      const value = answers[name];
      answer = typeof value === 'function' ? await value(button) : value;
      el.close();
    });
    el.addEventListener('close', () => resolve(answer));
  });

/** Returns true only when `action` was chosen. */
export const confirmDialog = (title, body, action, { back = tr`Cancel`, kind = 'danger', className } = {}) =>
  answerOf(
    dialog(
      html`<h2>${title}</h2>
        ${typeof body === 'string' ? html`<p>${body}</p>` : body}
        <div class="actions">
          <button class="btn" data-close>${back}</button>
          <button class="btn ${kind}" data-yes>${action}</button>
        </div>`,
      { className },
    ),
    { yes: true },
    false,
  );
