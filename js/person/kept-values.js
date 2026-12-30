// Files that may only be viewed keep their value when the card changes it, so the data will differ. Told below the field at once.
import { FIELD_NAMES, valueOf } from '../data/fields.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { $, $$, put } from '../ui/dom.js';
import { copiesOf, fileNames, warningLine } from './conflicts.js';
import { isUnsettled } from './draft.js';
import { inputOf, toInput } from './labels.js';

/** The value of a field in the open card is the same as `value` from a file. */
export function isSameInCard({ values, newPhotos }, field, value) {
  if (newPhotos[field]) return false;
  // The date stays in the hidden field when "deceased" is turned off, but it is not saved then.
  if (field === 'death' && !values.deceased) return !value;
  if (field === 'death' && !values.death_date) return value === '?';
  const now = field === 'grave_pin' ? valueOf(values, field) : values[inputOf(field)];
  return now === toInput(field, value);
}

/** What stays in the view-only files against a field changed in the card: [{ file, value }]. `conflicts`: see conflictsOf. */
export function keptValues(data, draft, conflicts, field) {
  if (isUnsettled(draft, field)) return [];
  const found = conflicts.has(field)
    ? conflicts.get(field).flatMap(({ value, files }) => files.map((file) => ({ file, value })))
    : copiesOf(data, draft.base).map(({ file, copy }) => ({ file, value: valueOf(copy, field) }));
  return found.filter(({ file, value }) => !data.files[file].canEdit && !isSameInCard(draft, field, value));
}

/** Below the values to choose from, or below the field itself. */
function placeOf(el, field) {
  const choice = $(`[data-take="${field}"]`, el)?.closest('.choose');
  return choice ?? $(`[name="${inputOf(field)}"]`, el)?.closest('.hinted, fieldset, label:not(.file)');
}

export function drawKeptValues(el, data, draft, conflicts) {
  $$('[data-kept]', el).forEach((note) => note.remove());
  for (const field of FIELD_NAMES) {
    const kept = keptValues(data, draft, conflicts, field);
    if (!kept.length) continue;
    const files = fileNames(data, unique(kept.map(({ file }) => file)));
    const note = document.createElement('div');
    note.dataset.kept = field;
    put(note, warningLine(tr`This will not be saved in: ${files}. You have no rights to change it.`));
    placeOf(el, field)?.after(note);
  }
}
