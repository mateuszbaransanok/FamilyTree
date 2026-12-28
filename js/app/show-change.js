// After undo and redo: scrolls the card to what has changed and highlights it for a moment.
import { relationId } from '../person/relations.js';
import { $$ } from '../ui/dom.js';

const WHOLE = ['.choose', '.chip.add', 'li', 'label'].join();

/** Keys that are only in one of the collections or have different values. */
function changedKeys(a, b) {
  const [x, y] = [a, b].map(
    (value) => new Map(value instanceof Set ? [...value].map((key) => [key, true]) : value),
  );
  return [...new Set([...x.keys(), ...y.keys()])].filter((key) => x.get(key) !== y.get(key));
}

const inputSelector = (key) => (key.startsWith('grave_l') ? '[data-grave-pin]' : `[name="${key}"]`);
const byKey = (keys, ...names) => keys.flatMap((key) => names.map((name) => `[data-${name}="${key}"]`));

function draftPlaces(draft, earlier) {
  const isSameCard = earlier?.initial === draft.initial;
  const part = (name, untouched = []) => changedKeys(draft[name], isSameCard ? earlier[name] : untouched);
  const fields = [
    ...changedKeys(Object.entries(draft.values), Object.entries(isSameCard ? earlier.values : draft.initial)),
    ...changedKeys(Object.entries(draft.newPhotos), Object.entries(isSameCard ? earlier.newPhotos : {})),
  ];
  return [
    ...fields.map(inputSelector),
    ...byKey(part('resolved'), 'take'),
    ...byKey(
      [...part('saveTo', draft.initialFiles), ...part('removeFrom')],
      'save-to',
      'remove-file',
      'restore-file',
    ),
    ...(part('removeFrom').length ? ['[data-remove-everywhere]', '[data-restore-everywhere]'] : []),
    ...byKey(
      [...part('removedRelations'), ...part('restoredRelations'), ...part('changedKinds')],
      'toggle-relation',
      'kind',
    ),
    ...byKey(part('keptRelations'), 'keep-relation'),
    ...(!isSameCard && draft.link ? ['[data-link]'] : []),
  ];
}

/** Someone was added: their row, or the button for adding when they are gone again. */
function relativePlaces({ card, created }, canon) {
  const added = card.ops?.find((op) => op.op === 'add');
  if (!added) return [];
  const id = added.existing || created.find((entry) => !entry.source)?.id;
  return byKey([relationId(added.relation, canon(id))], 'toggle-relation', 'kind').concat(
    `[data-add="${added.relation}"]`,
  );
}

/** Selectors of what differs between two neighbouring states of editing. */
export function changedPlaces([earlier, later], canon) {
  const draft = later.draft || later.left;
  if (draft) return draftPlaces(draft, earlier.draft || earlier.left);
  return later.steps.length > earlier.steps.length ? relativePlaces(later.steps.at(-1), canon) : [];
}

export function showChange(panel, places) {
  if (panel.hidden || !places.length) return;
  const visible = $$(places.join(), panel)
    .map((el) => el.closest('fieldset') || el.closest(WHOLE) || el)
    .filter((el) => el.getClientRects().length);
  const rows = visible.filter((el) => !('add' in el.dataset));
  const shown = rows.length ? rows : visible;
  shown[0]?.scrollIntoView({ block: 'center' });
  for (const el of new Set(shown)) {
    el.classList.add('changed');
    el.addEventListener('animationend', () => el.classList.remove('changed'), { once: true });
  }
}
