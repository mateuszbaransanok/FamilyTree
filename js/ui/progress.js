import { html, put } from './dom.js';

export const berries = (className = '') =>
  html`<div class="berries ${className}" aria-hidden="true"><i></i><i></i><i></i></div>`;

/** Covers the page while `fn` waits for Google, so that nobody clicks a second time. `isWhole`: a screen of its own. */
export async function during(message, fn, { isWhole = false } = {}) {
  const el = document.createElement('dialog');
  el.className = `progress${isWhole ? ' whole' : ''}`;
  put(
    el,
    html`${berries('working')}
      <p role="status">${message}</p>`,
  );
  el.oncancel = (event) => event.preventDefault();
  document.body.append(el);
  el.showModal();
  try {
    return await fn();
  } finally {
    el.close();
    el.remove();
  }
}
