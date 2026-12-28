import { tr } from '../i18n/i18n.js';

/** An error that explains to the user what is wrong. */
export const appError = (message, details) => Object.assign(new Error(message), details);

/** What to tell the user. Our own errors are plain ones with a text to read. Any other kind, such as a TypeError, comes from the browser: the user gets a general text, and the details go to the console. */
export function messageOf(error) {
  if (error?.name === 'Error' && error.message) return error.message;
  console.error(error);
  return tr`Something went wrong. Try again.`;
}
