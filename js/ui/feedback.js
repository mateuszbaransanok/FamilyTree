import { tr } from '../i18n/i18n.js';
import { $, $$ } from './dom.js';

const LEAVING_TIME = 300;

/** Shows a message in the corner of the page, in place of a finished “please wait”. Returns a function that lets it fade away. */
export function showMessage(message, className = '') {
  const box = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast ${className}`;
  el.textContent = message;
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

export function toast(message, isError = false) {
  setTimeout(showMessage(message, isError ? 'bad' : ''), isError ? 7000 : 3500);
}

/** Blocks the button and shows a spinner on it while saving and shows an error instead of losing it. */
export async function busy(button, fn) {
  if (button) button.disabled = button.ariaBusy = true;
  try {
    return await fn();
  } catch (error) {
    console.error(error);
    toast(error.message || tr`Something went wrong. Try again.`, true);
    return undefined;
  } finally {
    if (button) button.disabled = button.ariaBusy = false;
  }
}

export function showError(root, message, input) {
  const el = $('.err', root);
  el.textContent = message;
  el.hidden = !message;
  if (!input) return;
  input.focus({ preventScroll: true });
  input.scrollIntoView({ block: 'center' });
}
