// A list of changes: the new value stands out, the one it replaces is crossed out below it. A value given for the first time has
// nothing below. Lines are { text, sign } or { label, from, to }, where values are text or markup, such as a photo.
import { shorten } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { emptyMark } from './labels.js';

const shown = (value) => (typeof value === 'string' ? shorten(value) : value);

const changeLine = ({ text, sign = '', label, from, to }) =>
  text
    ? html`<li class="${sign}">${text}</li>`
    : html`<li>
        <small>${label}</small>
        <span
          >${to ? html`<b>${shown(to)}</b>` : emptyMark}${from && html`<s class="old">${shown(from)}</s>`}</span
        >
      </li>`;

export const changeList = (lines) =>
  html`<ul class="list diff">
    ${lines.map(changeLine)}
  </ul>`;
