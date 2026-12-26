import { gravePinPatch } from '../data/fields.js';
import { parseDate } from '../family/dates.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { isEmail } from '../lib/text.js';
import { LABELS } from './labels.js';

const formError = (message, field) => appError(message, { field });

/** An incomplete date already in the sheet does not block other changes. */
function readDate(field, text, base) {
  const date = parseDate(text);
  if (date !== null) return date;
  if (text === base[field]) return text;
  throw formError(
    tr`${LABELS[field]}: enter the full day, e.g. 12.05.1943, or leave the field empty.`,
    field,
  );
}

/** Form values ready to save. `base`: the person before the changes. Throws an error with the name of the field to correct. */
export function readPersonForm(values, base = {}) {
  const person = Object.fromEntries(
    Object.entries(values).map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]),
  );
  if (!person.first_name && !person.last_name)
    throw formError(tr`Enter a first name or a surname.`, 'first_name');
  if (!person.deceased) person.death_date = '';
  for (const field of ['birth_date', 'death_date']) person[field] = readDate(field, person[field], base);
  if (person.account && !isEmail(person.account))
    throw formError(tr`This does not look like an e-mail address.`, 'account');
  if (person.deceased) return person;
  return { ...person, cemetery: '', ...gravePinPatch(null) };
}

/** Photos added in the form. The living have no photo of a grave. */
export const addedPhotos = (newPhotos, { deceased }) =>
  Object.fromEntries(Object.entries(newPhotos).filter(([field]) => field === 'photo' || deceased));
