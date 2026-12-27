import { fullName, nameWithYears } from '../family/names.js';
import { avatar } from '../ui/avatar.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { spotsOf } from './conflicts.js';
import { aboutPerson } from './find-people.js';

export const personLine = (p, note) => html`${avatar(p)}<span>${fullName(p)}<small>${note}</small></span>`;

/** An entry on a list: who, closest relatives, the file and the number. */
export const entryLine = ({ data, ix }, p) =>
  html`${avatar(p)}<span
      >${nameWithYears(p)}<small>${aboutPerson(ix, p)}</small><small>${spotsOf(data, p)}</small></span
    >`;

/** The same top of the card when viewing and editing. On a phone it stays in place and the card can be pulled down by it. */
export const closeButton = html`<div class="tools card-top">
  <button type="button" class="pill round plain" data-close aria-label="Close card" title="Close card">
    ${icon('close')}
  </button>
</div>`;
