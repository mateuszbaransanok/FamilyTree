import { fullName, lifespan } from '../family/names.js';
import { personRow } from './entry.js';
import { findPeople, reasonsFor } from './find-people.js';
import { html } from '../ui/dom.js';
import { connectHints } from '../ui/suggestions.js';

const MAX_RESULTS = 8;

/** `isHolding`: the people already chosen stand in the field, before the text. */
export const searchField = (icon, label, { isHolding = false } = {}) =>
  html`<div class="find">
    ${icon}${isHolding && html`<div class="chosen-people"></div>`}<input
      type="search"
      placeholder="${label}"
      aria-label="${label}"
      autocomplete="off"
    />
    <ul class="dropdown" hidden></ul>
  </div>`;

/** `people`: whom to search, `ix`: gives the present index of the family, `isByName`: relatives and places do not count, `more(text)`: an extra row below the people. `handlers`: its buttons, which also get the list and `clear`. */
export function connectSearch(root, { ix, people, isByName, onPick, more = () => '', handlers = {} }) {
  const find = (typed) => {
    if (!typed.trim()) return [];
    return findPeople(ix(), people(), typed, { isByName }).slice(0, MAX_RESULTS);
  };
  /** Leaving the field also closes the keyboard on a phone. */
  const clear = () => {
    input.value = '';
    hide();
    input.blur();
  };
  const { input, list, hide } = connectHints(root, {
    find,
    contentOf: (p) => personRow(p, fullName(p), lifespan(p), ...reasonsFor(ix(), p, input.value)),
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
