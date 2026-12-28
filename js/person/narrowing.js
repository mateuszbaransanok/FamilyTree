// Choosing whom the statistics and the map are about: a search, the chosen people below it and which of their relatives count.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { SCOPES } from './scope.js';
import { connectSearch, searchField } from './search.js';

export const DEFAULT_SCOPE = 'descendants';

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

/** `choice`: what was chosen last time, { chosen, scope, selected }. People newly selected in the tree replace those chosen before, and then the result is true. */
export function takeSelected(choice, ix, selected) {
  const isNew = selected.length > 0 && selected.join() !== choice.selected;
  if (isNew) choice.chosen = [...selected];
  choice.selected = selected.join();
  choice.chosen = choice.chosen.filter((id) => ix.byId.has(id));
  return isNew;
}

const clearButton = html`<button type="button" class="pill plain" data-clear>
  ${icon('close')}<span>Clear filters</span>
</button>`;

/**
 * `onChange` runs after every change, and at once. `options`: { name: draw } for the buttons in `more`,
 * `defaults`: { name: value } of those options, to go back to.
 */
export function connectNarrowing(root, ix, choice, { onChange, options = {}, defaults = {} }) {
  const draw = () => {
    const isNarrowed = choice.chosen.length > 0;
    const isChanged = isNarrowed || Object.keys(defaults).some((name) => choice[name] !== defaults[name]);
    put($('.chosen-people', root), [chosenPills(ix, choice.chosen), isChanged && clearButton]);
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
    clear: () => {
      Object.assign(choice, defaults, { chosen: [], scope: DEFAULT_SCOPE });
      draw();
      $('.option [aria-pressed="true"]', root)?.focus(); // the pressed button is gone
    },
  });
  connectSearch($('.find', root), {
    people: () => [...ix.byId.values()].filter(({ id }) => !choice.chosen.includes(id)),
    onPick: (id) => {
      choice.chosen = [...choice.chosen, id];
      draw();
    },
  });
  draw();
}
