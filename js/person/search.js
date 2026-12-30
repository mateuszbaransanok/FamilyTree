import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { personRow } from './entry.js';
import { MAX_RESULTS, findPeople, reasonsFor } from './find-people.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { connectHints } from '../ui/suggestions.js';

/** `isHolding`: the people already chosen stand in the field, before the text. */
export const searchField = (sign, label, { isHolding = false } = {}) =>
  html`<div class="find">
    ${sign}${isHolding && html`<div class="chosen-people"></div>`}<input
      type="search"
      placeholder="${label}"
      aria-label="${label}"
      autocomplete="off"
    />
    <ul class="dropdown" hidden></ul>
  </div>`;

/** Beside someone the tree does not show now, because of the scope or the generations. */
const hiddenMark = () => {
  const text = tr`Not visible in the tree now. Choosing them shows everyone.`;
  return html`<i class="hidden-mark" role="img" aria-label="${text}" title="${text}">${icon('hidden')}</i>`;
};

/** `people`: whom to search, `ix`: gives the present index of the family, `isByName`: relatives and places do not count, `isHidden(id)`: whom to mark as not visible in the tree, `more(text)`: an extra row below the people. `handlers`: its buttons, which also get the list and `clear`. */
export function connectSearch(
  root,
  { ix, people, isByName, isHidden = () => false, onPick, more = () => '', handlers = {} },
) {
  const find = (typed) => {
    if (!typed.trim()) return [];
    return findPeople(ix(), people(), typed, { isByName });
  };
  /** Leaving the field also closes the keyboard on a phone. */
  const clear = () => {
    input.value = '';
    hide();
    input.blur();
  };
  const { input, list, hide } = connectHints(root, {
    find,
    most: MAX_RESULTS,
    contentOf: (p) =>
      html`${personRow(p, fullName(p), lifespan(p), ...reasonsFor(ix(), p, input.value))}${isHidden(p.id) && hiddenMark()}`,
    extra: (typed, found) => {
      const text = typed.trim();
      if (!text) return '';
      return more(text) || (!found.length && html`<li class="muted">No one like that in the tree.</li>`);
    },
    isEnterPicking: true,
    onPick: ({ id }) => {
      clear();
      onPick(id);
    },
    handlers: Object.fromEntries(
      Object.entries(handlers).map(([name, run]) => [name, (value) => run(value, { list, clear })]),
    ),
  });
}
