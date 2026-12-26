import { tr } from '../i18n/i18n.js';
import { html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { findTowns } from './town-search.js';

function townLine({ town }, i) {
  const [name, ...rest] = town.split(', ');
  return html`<li>
    <button type="button" class="chip" data-town="${i}">
      ${icon('pin')}<span>${name}<small>${rest.join(', ')}</small></span>
    </button>
  </li>`;
}

/** Looks for the towns and shows them in the `list` as buttons with data-town. Returns them in the same order. */
export async function listTowns(list, text) {
  put(list, html`<li class="muted">Looking for the place on the map…</li>`);
  try {
    const towns = await findTowns(text);
    put(list, towns.length ? towns.map(townLine) : html`<li class="muted">${tr`not found: ${text}`}</li>`);
    return towns;
  } catch (error) {
    console.warn(error);
    put(list, html`<li class="err">The search did not work. Try again in a moment.</li>`);
    return [];
  }
}
