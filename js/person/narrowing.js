// Choosing whom the statistics and the map are about: a search, the chosen people below it and which of their relatives count.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { SCOPES } from './scope.js';
import { connectSearch, searchField } from './search.js';

/** `more`: other options, next to the search. */
export const narrowingFields = (more = '') =>
  html`<div class="choice">
    ${searchField(icon('search'), tr`Narrow down to a person`)}
    <div class="chosen-people"></div>
    <div class="option scope"></div>
    ${more}
  </div>`;

export const segments = (name, title, options, current) =>
  html`<span>${title}</span>
    <div class="seg">
      ${options.map(
        ([key, { name: label, about }]) =>
          html`<button
            type="button"
            data-${name}="${key}"
            aria-pressed="${String(key === current)}"
            title="${about}"
          >
            ${label}
          </button>`,
      )}
    </div>`;

const chosenPills = (ix, chosen) =>
  chosen.map(
    (id) =>
      html`<button type="button" class="pill" data-drop="${id}" title="Remove from the choice">
        <span>${fullName(ix.byId.get(id))}</span>${icon('close')}
      </button>`,
  );

/** `options`: { name: value } besides the people, `saved`: a choice to go back to. */
export function startingChoice(ix, options, saved) {
  const choice = { chosen: [], scope: 'line', ...options, ...saved };
  return { ...choice, chosen: choice.chosen.filter((id) => ix.byId.has(id)) };
}

/** `onChange` runs after every change, and at once. `options`: { name: draw } for the buttons in `more`. */
export function connectNarrowing(root, ix, choice, { onChange, options = {} }) {
  const draw = () => {
    const isNarrowed = choice.chosen.length > 0;
    put($('.chosen-people', root), chosenPills(ix, choice.chosen));
    put($('.scope', root), isNarrowed && segments('scope', tr`Scope`, Object.entries(SCOPES), choice.scope));
    for (const drawOption of Object.values(options)) drawOption();
    onChange();
  };
  /** The pressed button is drawn again, so it needs the focus back. */
  const pick = (name) => (value) => {
    choice[name] = value;
    draw();
    $(`[data-${name}="${value}"]`, root).focus();
  };
  const names = ['scope', ...Object.keys(options)];
  onButtons(root, {
    ...Object.fromEntries(names.map((name) => [name, pick(name)])),
    drop: (id) => {
      choice.chosen = choice.chosen.filter((x) => x !== id);
      draw();
    },
  });
  connectSearch($('.find', root), {
    ix: () => ix,
    people: () => [...ix.byId.values()].filter(({ id }) => !choice.chosen.includes(id)),
    onPick: (id) => {
      choice.chosen = [...choice.chosen, id];
      draw();
    },
  });
  draw();
}
