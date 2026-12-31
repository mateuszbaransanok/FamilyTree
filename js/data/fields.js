import { lower } from '../lib/text.js';

/** What is written about a person, in the order of the card. The other lists of fields come from this one. */
export const CARD_KEYS = [
  'first_name',
  'last_name',
  'birth_name',
  'sex',
  'birth_date',
  'birth_place',
  'address',
  'deceased',
  'death_date',
  'cemetery',
  'bio',
];
export const TEXT_FIELDS = CARD_KEYS.filter((key) => !['sex', 'deceased'].includes(key));
export const PHOTO_FIELDS = ['photo', 'grave_photo'];
export const PLACE_FIELDS = ['birth_place', 'address', 'cemetery'];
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
/** The field that a key of a person belongs to. */
export const fieldOf = (key) => FIELD_NAMES.find((field) => FIELDS[field].includes(key)) ?? key;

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

/** Left empty, so another entry may fill it. No death is an answer too: this person is alive. */
export const isUnknown = (p, field) => field !== 'death' && !valueOf(p, field);

/** Nothing at all is known about this person. */
export const isBlank = (p) => !FIELD_NAMES.some((field) => valueOf(p, field));

export const copyField = (target, source, field) =>
  FIELDS[field].forEach((key) => {
    target[key] = source[key];
  });

// ---- Comparing ----
/** Entries of one person in different files have to be exactly the same: any other value, even an empty one or another letter case, is a conflict. */
export const equal = (a, b) => (a || '') === (b || '');

const normalized = (text) => lower(text).replace(/\s+/g, ' ');

const continues = (text, start, separator) => normalized(text).startsWith(normalized(start) + separator);

/** "Sanok, powiat sanocki" is more exact than "Sanok", and "Jan Adam" than "Jan". */
export const isMoreExact = (field, value, other) =>
  (DATE_FIELDS.includes(field) && value.startsWith(`${other}-`)) ||
  (PLACE_FIELDS.includes(field) && continues(value, other, ',')) ||
  (field === 'first_name' && !!other && continues(value, other, ' '));

const addsNothing = (field, mine, other) => !other || (field === 'death' && other === '?' && mine !== '?');
/** `other` adds nothing to `mine`: it is empty or less exact. */
export const knowsLess = (field, mine, other) =>
  addsNothing(field, mine, other) || isMoreExact(field, mine, other);

/** `card` starts as `mine`. Adds to it what only `other` knows, or knows more exactly. */
export function fillFrom(card, mine, other) {
  for (const field of FIELD_NAMES) {
    const value = valueOf(other, field);
    if (value && knowsLess(field, value, valueOf(mine, field))) copyField(card, other, field);
  }
}

/** One card from the copies of a person: the first one that knows something decides, and a more exact value goes before a less exact one. */
export function joinedCopies([first, ...others]) {
  const card = { ...first };
  others.forEach((copy) => fillFrom(card, card, copy));
  return card;
}
