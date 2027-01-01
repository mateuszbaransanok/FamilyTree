import { tr } from '../i18n/i18n.js';
import { personChoice } from '../person/entry.js';
import { html } from '../ui/dom.js';

/** Whom the choice covers, each as on any list where one person is chosen. `app`: { ix, data }. */
export const peopleList = (people, app) =>
  html`<h3>${tr`People: ${people.length}`}</h3>
    <ul class="people-list" tabindex="0">
      ${people.map((p) => html`<li><div class="chip">${personChoice(app, p)}</div></li>`)}
    </ul>`;
