import { lower } from '../lib/text.js';

export const TEXT_FIELDS = [
  'first_name',
  'last_name',
  'birth_name',
  'birth_date',
  'birth_place',
  'address',
  'death_date',
  'cemetery',
  'bio',
];
export const PHOTO_FIELDS = ['photo', 'grave_photo'];
const PLACE_FIELDS = ['birth_place', 'address', 'cemetery'];
const DATE_FIELDS = ['birth_date', 'death_date', 'death'];

/** The optional exact location of the grave. Other places are only names. */
const GRAVE_PIN = ['grave_lat', 'grave_lng'];

/** Fields compared between files. The date of death goes together with "deceased". */
export const FIELDS = {
  ...Object.fromEntries(
    [...TEXT_FIELDS.filter((k) => k !== 'death_date'), 'sex', ...PHOTO_FIELDS].map((k) => [k, [k]]),
  ),
  death: ['deceased', 'death_date'],
  grave_pin: GRAVE_PIN,
};
export const FIELD_NAMES = Object.keys(FIELDS);

// ---- The pin of the grave ----
const COORDINATES = /^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/;
const MAX_PIN_LENGTH = 100; // the pattern is slow on a very long text
const isCoordinate = (value, max) => typeof value === 'number' && Math.abs(value) <= max;

/** [latitude, longitude], or null when it is missing or impossible. */
export function gravePinOf(p) {
  const [lat, lng] = GRAVE_PIN.map((key) => p[key]);
  return isCoordinate(lat, 90) && isCoordinate(lng, 180) ? [lat, lng] : null;
}
export const gravePinPatch = (at) => Object.fromEntries(GRAVE_PIN.map((key, i) => [key, at?.[i] ?? null]));
export const showPin = (at) => (at ? at.join(', ') : '');
export function parsePin(text) {
  const [lat, lng] = ((text.length <= MAX_PIN_LENGTH && COORDINATES.exec(text)) || []).slice(1).map(Number);
  return isCoordinate(lat, 90) && isCoordinate(lng, 180) ? [lat, lng] : null;
}

export function valueOf(p, field) {
  if (field === 'death') return p.death_date || (p.deceased ? '?' : '');
  if (field === 'grave_pin') return showPin(gravePinOf(p));
  return p[field] || '';
}

/** Nothing at all is known about this person. */
export const isBlank = (p) => !FIELD_NAMES.some((field) => valueOf(p, field));

export const copyField = (target, source, field) =>
  FIELDS[field].forEach((key) => {
    target[key] = source[key];
  });

// ---- Comparing ----
const normalized = (text) => lower(text).replace(/\s+/g, ' ');
export const equal = (field, a, b) =>
  a === b || (!PHOTO_FIELDS.includes(field) && normalized(a) === normalized(b));

const continues = (text, start, separator) => normalized(text).startsWith(normalized(start) + separator);

/** "Sanok, powiat sanocki" is more exact than "Sanok", and "Jan Adam" than "Jan". */
export const isMoreExact = (field, value, other) =>
  (DATE_FIELDS.includes(field) && value.startsWith(`${other}-`)) ||
  (PLACE_FIELDS.includes(field) && continues(value, other, ',')) ||
  (field === 'first_name' && !!other && continues(value, other, ' '));

const addsNothing = (field, mine, other) => !other || (field === 'death' && other === '?' && mine !== '?');
const lacks = (field, mine, other) => addsNothing(field, mine, other) || isMoreExact(field, mine, other);

/** `card` starts as `mine`. Adds to it what only `other` knows, or knows more exactly. */
export function fillFrom(card, mine, other) {
  for (const field of FIELD_NAMES) {
    const value = valueOf(other, field);
    if (value && lacks(field, value, valueOf(mine, field))) copyField(card, other, field);
  }
}

/** A birth surname in place of the married one is an outdated entry, not a conflicting one. */
export const isBehind = (p, field, other) =>
  addsNothing(field, valueOf(p, field), other) ||
  (field === 'last_name' && !!p.birth_name && equal(field, other, p.birth_name));

/** What the screen shows when a person is in several files. */
export const shownValue = (copies, field) =>
  copies.reduce((shown, copy) => {
    const value = valueOf(copy, field);
    return value && (!shown || lacks(field, value, shown)) ? value : shown;
  }, '');
