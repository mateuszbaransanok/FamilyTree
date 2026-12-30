import { gravePinPatch, isBlank } from '../data/fields.js';
import { parseDate, readDate } from '../family/dates.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { isEmail } from '../lib/text.js';
import { LABELS } from './labels.js';

const formError = (message, field) => appError(message, { field });

/** An unclear date already in the sheet does not block other changes. */
function dateFrom(field, text, base) {
  const date = readDate(text);
  if (date !== null) return date;
  if (text === base[field]) return text;
  throw formError(
    tr`${LABELS[field]}: enter e.g. 1943-05-12, 1943-05, 1943 or ca. 1943, or leave the field empty.`,
    field,
  );
}

/** Certain only when the known parts differ: 1950 and 1950-05 do not tell. */
function diesBeforeBirth({ birth_date: born, death_date: died }) {
  const [a, b] = [parseDate(born), parseDate(died)];
  if (!a || !b) return false;
  const known = Math.min(a.length, b.length);
  return b.slice(0, known) < a.slice(0, known);
}

/** Form values ready to save. Nothing is required, but at least one thing has to be known. `base`: the person before the changes. Throws an error with the name of the field to correct. */
export function readPersonForm(values, { base = {}, newPhotos = {} } = {}) {
  const { share: _, shareMessage: __, ...own } = values; // not about the person
  const person = Object.fromEntries(
    Object.entries(own).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
  );
  if (!person.deceased) person.death_date = '';
  for (const field of ['birth_date', 'death_date']) person[field] = dateFrom(field, person[field], base);
  if (diesBeforeBirth(person))
    throw formError(
      tr`The date of death is earlier than the date of birth. Correct one of them.`,
      'death_date',
    );
  if (person.account && !isEmail(person.account))
    throw formError(tr`This does not look like an e-mail address.`, 'account');
  const known = person.deceased ? person : { ...person, cemetery: '', ...gravePinPatch(null) };
  if (isBlank({ ...known, ...addedPhotos(newPhotos, known) }) && !known.account)
    throw formError(tr`Fill in at least one field, for example the note.`, 'first_name');
  return known;
}

/** Photos added in the form. The living have no photo of a grave. */
export const addedPhotos = (newPhotos, { deceased }) =>
  Object.fromEntries(Object.entries(newPhotos).filter(([field]) => field === 'photo' || deceased));
