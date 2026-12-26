import { fullName, lifespan } from '../family/names.js';
import { matcher } from '../lib/text.js';
import { personLine } from './entry.js';
import { $, html, onButtons, put } from '../ui/dom.js';

const MAX_RESULTS = 8;

export const searchField = (icon, label, shortcut = '') =>
  html`<div class="find">
    ${icon}<input type="search" placeholder="${label}" aria-label="${label}" autocomplete="off" />${
      shortcut && html`<kbd aria-hidden="true">${shortcut}</kbd>`
    }
    <ul class="dropdown" hidden></ul>
  </div>`;

/** `more(text)`: an extra row below the people. `handlers`: its buttons, which also get the list and `clear`. */
export function connectSearch(root, { people, onPick, more = () => '', handlers = {} }) {
  const input = $('input', root);
  const list = $('ul', root);
  const hide = () => {
    list.hidden = true;
  };
  const clear = () => {
    input.value = '';
    hide();
  };
  input.oninput = () => {
    const text = input.value.trim();
    if (!text) {
      hide();
      return;
    }
    const matches = matcher(text);
    const found = people()
      .filter((p) => matches(`${fullName(p)} ${p.maiden_name} ${lifespan(p)}`))
      .slice(0, MAX_RESULTS);
    const rows = found.map(
      (p) => html`<li><button class="chip" data-id="${p.id}">${personLine(p, lifespan(p))}</button></li>`,
    );
    const extra = more(text);
    const nobody = !extra && html`<li class="muted">No one like that in the tree.</li>`;
    put(list, [rows.length ? rows : nobody, extra]);
    list.hidden = false;
  };
  input.onkeydown = (event) => {
    if (event.key === 'Enter') $('button', list)?.click();
    if (event.key === 'Escape') clear();
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      $('button', list)?.focus();
    }
  };
  onButtons(list, {
    id: (id) => {
      clear();
      onPick(id);
    },
    ...Object.fromEntries(
      Object.entries(handlers).map(([name, run]) => [name, (value) => run(value, { list, clear })]),
    ),
  });
  root.addEventListener('focusout', ({ relatedTarget }) => {
    if (!root.contains(relatedTarget)) hide();
  });
}
