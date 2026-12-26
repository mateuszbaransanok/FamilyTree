import { html } from './dom.js';
import { photoUrl } from './images.js';

export const avatar = (p, url = photoUrl(p.photo)) =>
  url
    ? html`<img class="av" src="${url}" alt="" loading="lazy" />`
    : html`<span class="av" aria-hidden="true">${(p.first_name || '?')[0]}${(p.last_name || '')[0]}</span>`;
