import { html } from './dom.js';
import { icon } from './icons.js';
import { photoUrl } from './images.js';

export const initials = (p) => [p.first_name, p.last_name].map((name) => name?.[0] || '').join('');

export const avatar = (p, url = photoUrl(p.photo)) =>
  url
    ? html`<img class="av" src="${url}" alt="" loading="lazy" />`
    : html`<span class="av" aria-hidden="true">${initials(p) || icon('person')}</span>`;
