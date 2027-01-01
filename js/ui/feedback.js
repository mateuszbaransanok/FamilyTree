import { messageOf } from '../lib/errors.js';
import { $, $$, html, put } from './dom.js';
import { tr } from '../i18n/i18n.js';
import { iconButton } from './icon-button.js';
import { icon } from './icons.js';

// ---- Notes that stay in place ----
/** A frame above what it is about, such as a card. `kind`: the icon, warn or info. */
export const warnBox = (content, kind = 'warn') =>
  html`<div class="warn">${icon(kind)}<span>${content}</span></div>`;
/** A quieter line next to what it is about. */
export const warningLine = (content) => html`<p class="alt">${icon('warn')}<span>${content}</span></p>`;

const LEAVING_TIME = 300;
const READING_TIME_PER_LETTER = 70;
/** `done`: it worked, `note`: worth knowing, `bad`: it failed. `time`: the least it stays, longer for a long text. */
const KINDS = {
  done: { icon: 'check', time: 3500 },
  note: { icon: 'info', time: 6000 },
  bad: { icon: 'alert', time: 10000 },
};

const lastDialog = () => $$('dialog[open]').at(-1);

/**
 * Puts the messages above everything, inside the dialog opened last: while it is open, the browser lets nothing outside
 * it be clicked, so the cross of a message over it would not work.
 */
function raise(box) {
  if (box.matches(':popover-open')) box.hidePopover();
  (lastDialog() ?? document.body).append(box);
  box.showPopover();
}

/** The on-screen keyboard covers the bottom of the page without making it smaller, so the messages go up above it. */
function stayAboveKeyboard(box) {
  const view = window.visualViewport;
  if (!view) return;
  const follow = () => {
    const covered = Math.max(0, innerHeight - view.offsetTop - view.height);
    box.style.setProperty('--keyboard', `${Math.round(covered)}px`);
  };
  view.addEventListener('resize', follow);
  view.addEventListener('scroll', follow);
  follow();
}

let messages = null; // kept, because a dialog taken off the page takes them with it
function messagesBox() {
  if (messages) return messages;
  messages = $('#toasts');
  stayAboveKeyboard(messages);
  // They move when a dialog opens, closes or is taken off the page.
  const observer = new MutationObserver(() => {
    const isInPlace = messages.parentElement === (lastDialog() ?? document.body);
    if (!isInPlace) raise(messages);
  });
  observer.observe(document.documentElement, { subtree: true, attributeFilter: ['open'] });
  observer.observe(document.body, { childList: true });
  return messages;
}

/**
 * Shows a message in the corner of the page, in place of a finished “please wait”. `kind`: one of KINDS or `working`.
 * `action`: { label, run }, a button next to the message. Returns a function that lets it fade away.
 */
export function showMessage(message, kind, { action } = {}) {
  const box = messagesBox();
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  const isBad = kind === 'bad';
  if (isBad) el.role = 'alert'; // read at once, not after what the screen reader is saying
  put(
    el,
    html`<i class="badge">${KINDS[kind] && icon(KINDS[kind].icon)}</i
      ><span>${message}</span>
      ${action && html`<button type="button" class="btn small" data-act>${action.label}</button>`}
      ${kind !== 'working' && iconButton('close', tr`Close`, html`data-dismiss`)}`,
  );
  $$('.working', box).forEach((earlier) => earlier.remove());
  box.append(el);
  raise(box);
  const fade = () => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), LEAVING_TIME);
  };
  el.addEventListener('click', ({ target }) => {
    if (target.closest('[data-act]')) action.run();
    if (target.closest('[data-act], [data-dismiss]')) fade();
  });
  return fade;
}

/** Every message goes away by itself, an error later, so that there is time to read it and act on it. */
export function toast(message, kind = 'done', { action } = {}) {
  const fade = showMessage(message, kind, { action });
  setTimeout(fade, Math.max(KINDS[kind].time, String(message).length * READING_TIME_PER_LETTER));
}

/** Trying again makes earlier errors out of date: next to “Saved” they would say the opposite. */
export const clearErrors = () => $$('.toast.bad', messages ?? document).forEach((el) => el.remove());

export function showFailure(error) {
  toast(messageOf(error), 'bad');
}

/** Blocks the button and shows a spinner on it while saving and shows an error instead of losing it. */
export async function busy(button, fn) {
  if (button) button.disabled = button.ariaBusy = true;
  try {
    return await fn();
  } catch (error) {
    showFailure(error);
    return undefined;
  } finally {
    if (button) button.disabled = button.ariaBusy = false;
  }
}

/**
 * What is wrong in a form, as a message in the corner. `input`: the field to correct, which gets a red edge and the focus
 * until something is typed in it. An empty `message` only takes the red edges away from `root`.
 */
export function showError(root, message, target) {
  $$('[aria-invalid="true"]', root).forEach((field) => field.removeAttribute('aria-invalid'));
  if (!message) return;
  toast(message, 'bad');
  const input = target?.setAttribute ? target : target?.[0]; // a few boxes or options under one name
  if (!input) return;
  input.setAttribute('aria-invalid', 'true');
  const fix = () => {
    input.removeAttribute('aria-invalid');
    input.removeEventListener('input', fix);
  };
  input.addEventListener('input', fix);
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: 'center' });
}
