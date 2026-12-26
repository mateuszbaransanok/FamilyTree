import { tr } from '../i18n/i18n.js';
import { $, $$, html, put } from './dom.js';
import { icon } from './icons.js';

export function dialog(content, { className = '' } = {}) {
  const el = document.createElement('dialog');
  el.className = className;
  put(el, html`<button class="icon close" data-close aria-label="Close">${icon('close')}</button>${content}`);
  el.addEventListener('click', (event) => event.target.closest('[data-close]') && el.close());
  el.addEventListener('close', () => el.remove());
  document.body.append(el);
  el.showModal();
  return el;
}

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

/** Returns true only when `action` was chosen. */
export const confirmDialog = (title, body, action, { back = tr`Cancel`, kind = 'danger', className } = {}) =>
  new Promise((resolve) => {
    let confirmed = false;
    const el = dialog(
      html`<h2>${title}</h2>
        ${typeof body === 'string' ? html`<p>${body}</p>` : body}
        <div class="actions">
          <button class="btn" data-close>${back}</button>
          <button class="btn ${kind}" data-yes>${action}</button>
        </div>`,
      { className },
    );
    $('[data-yes]', el).onclick = () => {
      confirmed = true;
      el.close();
    };
    el.addEventListener('close', () => resolve(confirmed));
  });
