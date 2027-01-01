// Round buttons and links with an icon alone. The title shows on hover, and a screen reader reads the label.
import { tr } from '../i18n/i18n.js';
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

/** A square button with an icon alone, as in the bars and headings. `name`: it gets data-name. */
export const toolButton = (name, iconName, label, { disabled = false } = {}) =>
  html`<button
    type="button"
    class="icon"
    data-${name}
    aria-label="${label}"
    title="${label}"
    ${disabled && html`disabled`}
  >
    ${icon(iconName)}
  </button>`;

/** Smaller, the percent, larger and everything, for the tree and the preview of the picture. */
export const zoomControls = () =>
  html`<div class="zoom">
      ${toolButton('zoom-out', 'minus', tr`Zoom out`)}
      <output data-percent aria-label="Zoom level">100%</output>
      ${toolButton('zoom-in', 'plus', tr`Zoom in`)}
    </div>
    ${toolButton('fit', 'fit', tr`Show everything`)}`;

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
