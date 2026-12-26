import { tr } from '../i18n/i18n.js';
import { $, $$ } from './dom.js';

export function toast(message, isError = false) {
  const el = document.createElement('div');
  el.className = `toast${isError ? ' bad' : ''}`;
  el.textContent = message;
  // A dialog lies in a layer above the page, so the message has to go into it.
  const openDialog = $$('dialog[open]').at(-1);
  (openDialog || $('#toasts')).append(el);
  setTimeout(() => el.remove(), isError ? 7000 : 3500);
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
