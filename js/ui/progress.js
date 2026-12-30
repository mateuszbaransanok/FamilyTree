import { $, html, onButtons, put } from './dom.js';
import { clearErrors, showMessage } from './feedback.js';

/** A message that disappears sooner only flickers. */
const MIN_TIME = 1200;

/** Google usually answers within a few seconds. A stalled connection would look as if the page has hung. */
const SLOW_AFTER = 20_000;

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

/** After a while the screen says that it takes long, and offers to start `again`. */
function offerAgain(again) {
  const timer = setTimeout(() => {
    const slow = document.createElement('div');
    slow.className = 'slow';
    put(
      slow,
      html`<p>This is taking longer than usual. Check your internet connection.</p>
        <button class="btn primary" data-again>Try again</button>`,
    );
    onButtons(slow, { again });
    $('dialog.progress')?.append(slow);
  }, SLOW_AFTER);
  return () => clearTimeout(timer);
}

/** Blocks the page while `fn` waits for Google, so that nobody clicks a second time. `isWhole`: a screen of its own, `again`: what its button does when `fn` takes long. */
export async function during(message, fn, { isWhole = false, again } = {}) {
  clearErrors();
  const finish = isWhole ? wholeScreen(message) : inCorner(message);
  const stopWaiting = again && offerAgain(again);
  try {
    return await fn();
  } finally {
    stopWaiting?.();
    finish();
  }
}
