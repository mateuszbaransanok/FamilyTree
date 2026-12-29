// Choosing a person already in the tree: a search field with a list below it. The chosen person takes the place of both.
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { $, $$, focusWithMouse, html, onButtons, put } from '../ui/dom.js';
import { iconButton } from '../ui/icon-button.js';
import { personRow } from './entry.js';
import { aboutPerson, findPeople, reasonsFor } from './find-people.js';

const MAX_RESULTS = 60;

export const personPicker = (label) =>
  html`<div class="picker">
    <div data-search>
      <label
        >${label}<input
          type="search"
          autocomplete="off"
          placeholder="name, year, place or a relative"
          data-query
      /></label>
      <ul class="rel people"></ul>
    </div>
    <div class="chosen" data-chosen hidden></div>
  </div>`;

/** `extraOf(p)`: another line about a person, such as who they already are to the first one. Returns the search field. */
export function connectPicker(root, { ix, people, extraOf = () => '', onPick }) {
  const [input, list, search, chosen] = ['[data-query]', '.people', '[data-search]', '[data-chosen]'].map(
    (selector) => $(selector, root),
  );
  const line = (p) => {
    const about = aboutPerson(ix, p);
    const places = reasonsFor(ix, p, input.value).filter((reason) => reason !== about);
    return personRow(p, nameWithYears(p), about, ...places, extraOf(p));
  };
  const row = (p) => html`<li><button type="button" class="chip" data-id="${p.id}">${line(p)}</button></li>`;

  const draw = () => {
    const found = findPeople(ix, people, input.value);
    const more = found.length - MAX_RESULTS;
    put(
      list,
      html`${found.slice(0, MAX_RESULTS).map(row)}
      ${!found.length && html`<li class="muted">No one like that in the tree.</li>`}
      ${more > 0 && html`<li class="muted">And others: ${more}. Type more to find them.</li>`}`,
    );
    list.scrollTop = 0;
  };
  const show = (p) => {
    search.hidden = !!p;
    chosen.hidden = !p;
    if (p)
      put(
        chosen,
        html`<div class="chip">${line(p)}</div>
          ${iconButton('edit', tr`Change`, html`data-change`)}`,
      );
  };

  input.oninput = draw;
  root.addEventListener('keydown', (event) => {
    const buttons = $$('button', list);
    const at = buttons.indexOf(document.activeElement);
    if (event.key === 'Enter' && event.target === input) {
      event.preventDefault(); // the form is not ready to be sent yet
      if (input.value.trim()) buttons[0]?.click();
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || search.hidden) return;
    event.preventDefault();
    (buttons[at + step] || (step < 0 ? input : buttons.at(-1)))?.focus();
  });
  onButtons(root, {
    id: (id) => {
      const p = people.find((x) => x.id === id);
      show(p);
      onPick(p);
      $('[data-change]', chosen)?.focus();
    },
    change: () => {
      show(null);
      onPick(null);
      input.select();
      focusWithMouse(input);
    },
  });
  draw();
  return input;
}
