// Choosing whom a window is about: a search with the chosen people in it, which of their relatives count, and which generations.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { $, html, onButtons, put, redraw } from '../ui/dom.js';
import { selectOptions } from '../ui/form.js';
import { iconButton } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { ALL } from '../tree/generations.js';
import { connectSlider, generationSlider } from './generation-slider.js';
import { EVERYONE, SCOPE_CHOICES, generationScale, rangeWith, scopeFrom } from './scope.js';
import { connectSearch, searchField } from './search.js';

/** A search with the chosen people in it, under its name. */
export const peopleField = (title, hint) =>
  html`<div class="option">
    <span>${title}</span>
    ${searchField(icon('search'), hint, { isHolding: true })}
  </div>`;

/** `more`: other options, next to the search. */
export const narrowingFields = (more = '', hint = tr`Narrow down to a person`) =>
  html`<div class="choice">
    ${peopleField(tr`People`, hint)}
    <div class="option scope"></div>
    <div class="option generations">${generationSlider()}</div>
    ${more}
  </div>`;

export const segments = (name, title, options, current) =>
  html`<span>${title}</span>
    <div class="seg" role="group" aria-label="${title}">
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

export const personPill = (p, action, value = '') =>
  html`<button type="button" class="pill" data-${action}="${value}" title="Remove from the choice">
    <span>${fullName(p)}</span>${icon('close')}
  </button>`;

const clearButton = () =>
  iconButton('close', tr`Remove everyone from the choice`, html`data-clear`, { className: 'clear' });

/** Without anyone chosen there is nobody whose relatives could count. */
const scopeField = ({ chosen, scope }) => {
  const current = scope || EVERYONE;
  const entries = Object.entries(SCOPE_CHOICES).map(([key, { name }]) => [key, name]);
  const about = chosen.length ? SCOPE_CHOICES[current].about : tr`Choose a person first`;
  return html`<span>Scope</span>
    <drop-list aria-label="Scope" title="${about}" ${!chosen.length && html`disabled`}>
      ${selectOptions(entries, current)}
    </drop-list>`;
};

/** The present filter with other options of the window. The people may have been removed since then. */
export function startingChoice(ix, { chosen, scope, range = ALL }, options) {
  const known = chosen.filter((id) => ix.byId.has(id));
  return { ...options, chosen: known, scope: known.length ? scope : null, range };
}

/** `onFilter` gets every new filter. `onChange` runs after every change, and at once. `options`: { name: draw } for the buttons in `more`, `firstScope`: whom choosing the first person means. */
export function connectNarrowing(
  root,
  ix,
  choice,
  { onFilter = () => {}, onChange, options = {}, firstScope = 'line' },
) {
  const input = $('.find input', root);
  const hint = input.placeholder;
  const scope = $('.scope', root);
  const draw = () => {
    const pills = choice.chosen.map((id) => personPill(ix.byId.get(id), 'drop', id));
    put($('.chosen-people', root), html`${pills}${pills.length > 0 && clearButton()}`);
    input.placeholder = pills.length ? ' ' : hint; // not empty: the styles tell by it whether something is typed
    redraw(scope, scopeField(choice));
    drawGenerations();
    for (const drawOption of Object.values(options)) drawOption();
    onChange();
  };
  const filter = (chosen, wanted, wantedRange = choice.range) => {
    const range = rangeWith(ix, chosen, wantedRange);
    Object.assign(choice, { chosen, scope: chosen.length ? wanted : null, range });
    onFilter({ chosen, scope: choice.scope, range });
    draw();
  };
  const drawGenerations = connectSlider($('.generations', root), {
    scaleNow: () => generationScale(ix, choice),
    onRange: (range) => filter(choice.chosen, choice.scope, range),
  });
  /** The pressed button is drawn again, so it needs the focus back. */
  const pick = (name, change) => (value) => {
    change(value);
    $(`[data-${name}="${value}"]`, root).focus();
  };
  const pickOption = (name) =>
    pick(name, (value) => {
      choice[name] = value;
      draw();
    });
  onButtons(root, {
    clear: () => filter([], null),
    ...Object.fromEntries(Object.keys(options).map((name) => [name, pickOption(name)])),
    drop: (id) =>
      filter(
        choice.chosen.filter((x) => x !== id),
        choice.scope,
      ),
  });
  scope.addEventListener('change', ({ target }) => filter(choice.chosen, scopeFrom(target.value)));
  input.addEventListener('keydown', ({ key, repeat }) => {
    if (key === 'Backspace' && !repeat && !input.value && choice.chosen.length)
      filter(choice.chosen.slice(0, -1), choice.scope);
  });
  connectSearch($('.find', root), {
    ix: () => ix,
    people: () => [...ix.byId.values()].filter(({ id }) => !choice.chosen.includes(id)),
    // Looking for a person here means only their family, so everyone would be a surprise.
    onPick: (id) => filter([...choice.chosen, id], choice.scope || firstScope),
  });
  draw();
}
