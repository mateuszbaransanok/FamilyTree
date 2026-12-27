// Which of a person's places the map shows. Each kind has its own colour of the pin.
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';

/** The class with the colour of the pin. */
export const PIN_OF = { cemetery: 'grave', address: 'residence', birth_place: 'birth' };

const NAMES = { cemetery: tr`Burial`, address: tr`Residence`, birth_place: tr`Birth` };

/** The name of the kind, and the place when given, after a ring in the colour of the pin. */
export const placeMark = (field, text = '') =>
  html`<span class="map-key ${PIN_OF[field]}">${[NAMES[field], text].filter(Boolean).join(': ')}</span>`;

/** `about`: shown after pointing at the name. */
export const PLACES = {
  last: {
    name: tr`Last known`,
    about: tr`The burial place of the deceased, and if it is not known, the residence, and then the place of birth`,
  },
  cemetery: { name: placeMark('cemetery'), about: tr`Only the deceased, at their graves` },
  address: { name: placeMark('address'), about: tr`Where they live or lived` },
  birth_place: { name: placeMark('birth_place'), about: tr`Where they were born` },
};
