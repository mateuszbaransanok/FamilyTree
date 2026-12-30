import { fullName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { avatar } from '../ui/avatar.js';
import { html } from '../ui/dom.js';
import { iconButton } from '../ui/icon-button.js';
import { spotsOf } from './conflicts.js';
import { aboutPerson } from './find-people.js';

/** Someone on a list: the photo, the `name` and below it the `notes`, each on its own line. */
export const personRow = (p, name, ...notes) =>
  html`${avatar(p)}<span>${name}${notes.filter(Boolean).map((note) => html`<small>${note}</small>`)}</span>`;

export const personLine = (p, note) => personRow(p, fullName(p), note);

/** A relative on the card, when viewing and editing. One click leads to them, and the back button of the browser returns. */
export const relativeChip = (p, note) =>
  html`<button type="button" class="chip" data-go="${p.id}" title="Go to this person">
    ${personLine(p, note)}
  </button>`;

/** An entry on a list: who, closest relatives, the file and the number. */
export const entryLine = ({ data, ix }, p) =>
  personRow(p, nameWithYears(p), aboutPerson(ix, p), spotsOf(data, p));

/** The same top of the card when viewing and editing. On a phone it stays in place and the card can be pulled down by it. */
export const closeButton = html`<div class="tools card-top">
  ${iconButton('close', tr`Close card`, html`data-close`)}
</div>`;
