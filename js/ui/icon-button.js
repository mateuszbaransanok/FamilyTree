// Round buttons and links with an icon alone. The title shows on hover, and a screen reader reads the label.
import { html } from './dom.js';
import { icon } from './icons.js';

/** `attributes`: what it does, such as html`data-back`. `label`: when it should say more than the title, for example about whom. */
export const iconButton = (name, title, attributes, { label = title, className = '' } = {}) =>
  html`<button
    type="button"
    class="pill round plain ${className}"
    ${attributes}
    title="${title}"
    aria-label="${label}"
  >
    ${icon(name)}
  </button>`;

/** `isOutside`: opens in a new tab. */
export const iconLink = (name, title, href, { label = title, isOutside = true } = {}) =>
  html`<a
    class="pill round plain"
    href="${href}"
    ${isOutside && html`target="_blank" rel="noopener"`}
    title="${title}"
    aria-label="${label}"
    >${icon(name)}</a
  >`;
