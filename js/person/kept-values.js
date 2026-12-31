// Files that may only be viewed keep their value when the card changes it, so the data will differ. Told below the field at once.
import { FIELD_NAMES, valueOf } from '../data/fields.js';
import { unique } from '../lib/collections.js';
import { $, $$, put } from '../ui/dom.js';
import { copiesOf, notSavedText, valueIn, warningLine } from './conflicts.js';
import { isUnsettled } from './draft.js';
import { inputOf, toInput } from './labels.js';
import { holdersOf, kindDiffsOf, kindOf, relationId } from './relations.js';

/** The value of a field in the open card is the same as `value` from a file. */
export function isSameInCard({ values, newPhotos }, field, value) {
  if (newPhotos[field]) return false;
  // The date stays in the hidden field when "deceased" is turned off, but it is not saved then.
  if (field === 'death' && !values.deceased) return !value;
  if (field === 'death' && !values.death_date) return value === '?';
  const now = field === 'grave_pin' ? valueOf(values, field) : values[inputOf(field)];
  return now === toInput(field, value);
}

/** What stays in the view-only files against a field changed in the card: [{ file, value }]. A linked entry counts too. */
export function keptValues(data, draft, field) {
  if (isUnsettled(draft, field)) return [];
  const card = data.byId.get(draft.id) ?? draft.base;
  const linked = draft.link ? [data.byId.get(draft.link.id)] : [];
  return [card, ...linked]
    .flatMap((p) => copiesOf(data, p).map((entry) => ({ ...entry, id: p.id })))
    .filter(({ file }) => !data.files[file].canEdit)
    .map(({ id, ...entry }) => ({ file: entry.file, value: valueIn(data, id, entry, field) }))
    .filter(({ value }) => !isSameInCard(draft, field, value));
}

/** The view-only files that keep another kind of a relationship than the one chosen in the card. */
export function filesWithOtherKind({ ix, data }, draft, relation, other) {
  const chosen = draft.changedKinds.get(relationId(relation, other));
  if (!chosen) return [];
  const differing = new Map(
    kindDiffsOf(data, draft.id, relation, other).map(({ file, kind }) => [file, kind]),
  );
  const shown = kindOf(ix, draft.id, relation, other);
  return holdersOf(data, draft.id, relation, other).filter(
    (file) => !data.files[file].canEdit && (differing.get(file) ?? shown) !== chosen,
  );
}

/** Below the values to choose from, or below the field itself. For someone alive the date of death is hidden, so its note goes below the switch. */
function placeOf(el, field) {
  const isDeath = field === 'death';
  const choice = $(isDeath ? '[data-life], [data-take="death"]' : `[data-take="${field}"]`, el);
  if (choice) return choice.closest('.answers');
  const name = isDeath && $('[data-dead]', el)?.hidden ? 'deceased' : inputOf(field);
  return $(`[name="${name}"]`, el)?.closest('.hinted, fieldset, label:not(.file)');
}

export function drawKeptValues(el, data, draft) {
  $$('[data-kept]', el).forEach((note) => note.remove());
  for (const field of [...FIELD_NAMES, 'account']) {
    const files = unique(keptValues(data, draft, field).map(({ file }) => file));
    if (!files.length) continue;
    const note = document.createElement('div');
    note.dataset.kept = field;
    put(note, warningLine(notSavedText(data, files)));
    placeOf(el, field)?.after(note);
  }
}
