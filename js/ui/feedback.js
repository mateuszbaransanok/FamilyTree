import { messageOf } from '../lib/errors.js';
import { $, $$, html, put } from './dom.js';
import { tr } from '../i18n/i18n.js';
import { iconButton } from './icon-button.js';
import { icon } from './icons.js';

const LEAVING_TIME = 300;
const READING_TIME_PER_LETTER = 70;
/** `done`: it worked, `note`: worth knowing, `bad`: it failed. */
const KINDS = {
  done: { icon: 'check', time: 3500 },
  note: { icon: 'info', time: 6000 },
  bad: { icon: 'alert' },
};

/**
 * Shows a message in the corner of the page, in place of a finished “please wait”. `kind`: one of KINDS or `working`.
 * `action`: { label, run }, a button next to the message. Returns a function that lets it fade away.
 */
export function showMessage(message, kind, { action } = {}) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  const isBad = kind === 'bad';
  if (isBad) el.role = 'alert'; // read at once, not after what the screen reader is saying
  put(
    el,
    html`<i class="badge">${KINDS[kind] && icon(KINDS[kind].icon)}</i
      ><span>${message}</span>
      ${action && html`<button type="button" class="btn small" data-act>${action.label}</button>`}
      ${isBad && iconButton('close', tr`Close`, html`data-dismiss`)}`,
  );
  $$('.working', box).forEach((earlier) => earlier.remove());
  box.append(el);
  // Opening the box again puts it above the dialogs opened in the meantime.
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover();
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

/** An error stays until it is closed, so that there is time to read it and act on it. */
export function toast(message, kind = 'done', { action } = {}) {
  const fade = showMessage(message, kind, { action });
  if (kind !== 'bad') setTimeout(fade, Math.max(KINDS[kind].time, message.length * READING_TIME_PER_LETTER));
}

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

export function showError(root, message, input) {
  const el = $('.err', root);
  el.textContent = message;
  el.hidden = !message;
  if (!input) {
    el.scrollIntoView({ block: 'nearest' });
    return;
  }
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: 'center' });
}
