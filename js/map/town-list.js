import { tr } from '../i18n/i18n.js';
import { html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { findTowns } from './town-search.js';

export function placeLine(text) {
  const [name, ...rest] = text.split(', ');
  return html`${icon('pin')}<span
      >${name}${rest.length > 0 && html`<small>${rest.join(', ')}</small>`}</span
    >`;
}

const townRow = ({ town }, i) =>
  html`<li><button type="button" class="chip" data-town="${i}">${placeLine(town)}</button></li>`;

/** Looks for the towns and shows them in the `list` as buttons with data-town. Returns them in the same order. */
export async function listTowns(list, text) {
  put(list, html`<li class="muted">Looking for the place on the map…</li>`);
  try {
    const towns = await findTowns(text);
    put(list, towns.length ? towns.map(townRow) : html`<li class="muted">${tr`not found: ${text}`}</li>`);
    return towns;
  } catch (error) {
    console.warn(error);
    put(list, html`<li class="err">The search did not work. Try again in a moment.</li>`);
    return [];
  }
}
