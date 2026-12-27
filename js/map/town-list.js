import { tr } from '../i18n/i18n.js';
import { html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { townQuery } from './places.js';
import { findTowns } from './town-search.js';

/** `action`: the data attribute of the button. */
export function placeLine(text, action) {
  const [name, ...rest] = text.split(', ');
  return html`<li>
    <button type="button" class="chip" ${action}>
      ${icon('pin')}<span>${name}${rest.length > 0 && html`<small>${rest.join(', ')}</small>`}</span>
    </button>
  </li>`;
}

/** Looks for the towns and shows them in the `list` as buttons with data-town. Returns them in the same order. */
export async function listTowns(list, text) {
  if (!townQuery(text)) {
    put(list, html`<li class="muted">Add the town after the street and a comma.</li>`);
    return [];
  }
  put(list, html`<li class="muted">Looking for the place on the map…</li>`);
  try {
    const towns = await findTowns(text);
    const lines = towns.map(({ town }, i) => placeLine(town, html`data-town="${i}"`));
    put(list, lines.length ? lines : html`<li class="muted">${tr`not found: ${text}`}</li>`);
    return towns;
  } catch (error) {
    console.warn(error);
    put(list, html`<li class="err">The search did not work. Try again in a moment.</li>`);
    return [];
  }
}
