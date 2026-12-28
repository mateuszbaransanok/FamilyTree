import { fullName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { avatar } from '../ui/avatar.js';
import { $, html, put } from '../ui/dom.js';
import { iconButton } from '../ui/icon-button.js';
import { spotsOf } from './conflicts.js';
import { aboutPerson } from './find-people.js';

/** Someone on a list: the photo, the `name` and below it the `notes`, each on its own line. */
export const personRow = (p, name, ...notes) =>
  html`${avatar(p)}<span>${name}${notes.filter(Boolean).map((note) => html`<small>${note}</small>`)}</span>`;

export const personLine = (p, note) => personRow(p, fullName(p), note);

/** A relative on the card, when viewing and editing. Two clicks lead to them, so that nobody leaves the card by accident. */
export const relativeChip = (p, note) =>
  html`<button type="button" class="chip" data-go="${p.id}" title="Double-click to go to this person">
    ${personLine(p, note)}
  </button>`;

/** An entry on a list: who, closest relatives, the file and the number. */
export const entryLine = ({ data, ix }, p) =>
  personRow(p, nameWithYears(p), aboutPerson(ix, p), spotsOf(data, p));

/** The same top of the card when viewing and editing. On a phone it stays in place and the card can be pulled down by it. */
const cross = iconButton('close', tr`Close card`, html`data-close`);
const tick = iconButton('check', tr`Accept changes`, html`data-accept`);

export const closeButton = html`<div class="tools card-top">${cross}</div>`;

/** While the card has changes, a tick to accept them stands in place of the cross. */
export function drawCardTop(panel, isChanged) {
  const top = $('.card-top', panel);
  if (!top || !!$('[data-accept]', top) === isChanged) return;
  const hadFocus = top.contains(document.activeElement);
  put(top, isChanged ? tick : cross);
  if (hadFocus) $('button', top).focus();
}
