import { fullName } from '../family/names.js';
import { avatar } from '../ui/avatar.js';
import { html } from '../ui/dom.js';

/** Someone on a list: the photo, the `name` and below it the `notes`, each on its own line. */
export const personRow = (p, name, ...notes) =>
  html`${avatar(p)}<span>${name}${notes.filter(Boolean).map((note) => html`<small>${note}</small>`)}</span>`;

export const personLine = (p, note) => personRow(p, fullName(p), note);

/** A relative on the card, when viewing and editing. One click leads to them, and the back button of the browser returns. */
export const relativeChip = (p, note) =>
  html`<button type="button" class="chip" data-go="${p.id}" title="Go to this person">
    ${personLine(p, note)}
  </button>`;
