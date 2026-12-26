import { html, put } from './dom.js';
import { showMessage } from './feedback.js';

/** A message that disappears sooner only flickers. */
const MIN_TIME = 1200;

/** A dialog over the whole page, so that nothing can be clicked. */
function openCover(className, message, content = '') {
  const el = document.createElement('dialog');
  el.className = className;
  el.ariaLabel = message;
  put(el, content);
  el.oncancel = (event) => event.preventDefault();
  document.body.append(el);
  el.showModal();
  return () => {
    el.close();
    el.remove();
  };
}

const wholeScreen = (message) =>
  openCover(
    'cover progress',
    message,
    html`<div class="berries" aria-hidden="true"><i></i><i></i><i></i></div>
      <p role="status">${message}</p>`,
  );

function inCorner(message) {
  const uncover = openCover('cover', message);
  const hideMessage = showMessage(message, 'working');
  const start = Date.now();
  return () => {
    uncover();
    setTimeout(hideMessage, MIN_TIME - (Date.now() - start));
  };
}

/** Blocks the page while `fn` waits for Google, so that nobody clicks a second time. `isWhole`: a screen of its own. */
export async function during(message, fn, { isWhole = false } = {}) {
  const finish = isWhole ? wholeScreen(message) : inCorner(message);
  try {
    return await fn();
  } finally {
    finish();
  }
}
