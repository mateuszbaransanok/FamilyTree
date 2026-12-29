import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

/** The explanation shows on hover. */
const warning = (text) =>
  html`<span class="warning" role="img" title="${text}" aria-label="${text}">${icon('warn')}</span>`;

/** Whom the choice covers. `noteOf`: a side note, `warningOf`: what to watch out for, if anything. */
export const peopleList = (people, { noteOf, warningOf }) =>
  html`<h3>${tr`People: ${people.length}`}</h3>
    <ul class="people-list" tabindex="0">
      ${people.map(
        (p) =>
          html`<li>
            <span>${nameWithYears(p)}<small>${noteOf(p)}</small></span
            >${warningOf(p) && warning(warningOf(p))}
          </li>`,
      )}
    </ul>`;
