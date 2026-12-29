import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';

/** Whom the choice covers. `noteOf`: a side note. */
export const peopleList = (people, { noteOf }) =>
  html`<h3>${tr`People: ${people.length}`}</h3>
    <ul class="people-list" tabindex="0">
      ${people.map(
        (p) =>
          html`<li>
            <span>${nameWithYears(p)}<small>${noteOf(p)}</small></span>
          </li>`,
      )}
    </ul>`;
