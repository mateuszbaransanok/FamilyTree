import { tr } from '../i18n/i18n.js';
import { $, $$, html, put } from './dom.js';
import { icon } from './icons.js';

const LEAVING_TIME = 300;
const READING_TIME_PER_LETTER = 70;
/** `done`: it worked, `note`: worth knowing, `bad`: it failed. */
const KINDS = {
  done: { icon: 'check', time: 3500 },
  note: { icon: 'info', time: 6000 },
  bad: { icon: 'alert', time: 7000 },
};

/** Shows a message in the corner of the page, in place of a finished “please wait”. `kind`: one of KINDS or `working`. Returns a function that lets it fade away. */
export function showMessage(message, kind) {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  put(el, html`<i class="badge">${KINDS[kind] && icon(KINDS[kind].icon)}</i><span>${message}</span>`);
  $$('.working', box).forEach((earlier) => earlier.remove());
  box.append(el);
  // Opening the box again puts it above the dialogs opened in the meantime.
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover();
  return () => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), LEAVING_TIME);
  };
}

export function toast(message, kind = 'done') {
  setTimeout(
    showMessage(message, kind),
    Math.max(KINDS[kind].time, message.length * READING_TIME_PER_LETTER),
  );
}

export function showFailure(error) {
  console.error(error);
  toast(error?.message || tr`Something went wrong. Try again.`, 'bad');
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
