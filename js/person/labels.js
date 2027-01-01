import { PHOTO_FIELDS } from '../data/fields.js';
import { showDate } from '../family/dates.js';
import { kindsOf } from '../family/kinds.js';
import { tr } from '../i18n/i18n.js';
import { shorten } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { photoUrl } from '../ui/images.js';

export const LABELS = {
  first_name: tr`First name`,
  last_name: tr`Surname`,
  birth_name: tr`Birth surname`,
  sex: tr`Sex`,
  birth_date: tr`Date of birth`,
  birth_place: tr`Place of birth`,
  deceased: tr`Deceased`,
  death_date: tr`Date of death`,
  death: tr`Date of death`,
  address: tr`Place of residence`,
  cemetery: tr`Place of burial`,
  grave_pin: tr`Coordinates of the grave`,
  bio: tr`Note`,
  photo: tr`Photo`,
  grave_photo: tr`Photo of the grave`,
  account: tr`Linked Google account`,
};
/** The form field that shows a value from a file. */
export const inputOf = (field) => (field === 'death' ? 'death_date' : field);
export const toInput = (field, value) => {
  if (value === '?') return '';
  return ['birth_date', 'death'].includes(field) ? showDate(value) : value;
};

export const SEX_WORDS = { F: tr`female`, M: tr`male` };

export function showValue(field, value) {
  if (!value) return tr`empty`;
  if (PHOTO_FIELDS.includes(field)) return tr`a different photo`;
  if (field === 'sex') return SEX_WORDS[value];
  if (field === 'death' && value === '?') return tr`deceased, no date`;
  return shorten(['birth_date', 'death'].includes(field) ? showDate(value) : value);
}

export const emptyMark = html`<i>empty</i>`;

/** A photo as a thumbnail, the rest as text. */
export function showSample(field, value) {
  if (!value) return emptyMark;
  if (PHOTO_FIELDS.includes(field)) return html`<img src="${photoUrl(value)}" alt="${LABELS[field]}" />`;
  return showValue(field, value);
}

/** A value with a small line above it that says where it comes from. */
export const sourced = (source, content) => html`<small>${source}</small><span>${content}</span>`;

export const kindName = (relation, kind) => kindsOf(relation)[kind].toLowerCase();
