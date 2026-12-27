// People with access to a file: a part of the sharing dialog. A long list starts short and gets a search.
import { tr } from '../i18n/i18n.js';
import { matcher } from '../lib/text.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { selectOptions } from '../ui/form.js';
import { ACCESS_OPTIONS } from './roles.js';

const LONG = 8;
const SHOWN_FIRST = 5;

const accessRow = ({ id, email, role }) =>
  html`<li>
    <div><b>${email}</b></div>
    ${
      role === 'owner'
        ? html`<span class="muted">owner</span>`
        : html`<label
            ><select data-role="${id}" aria-label="${tr`Access for ${email}`}">
              ${selectOptions(ACCESS_OPTIONS, role)}
            </select></label
          >`
    }
  </li>`;

/** The owner first, then by address. */
const inOrder = (people) =>
  [...people].sort((a, b) => (b.role === 'owner') - (a.role === 'owner') || a.email.localeCompare(b.email));

/**
 * Fills `el`. Returns a function that shows a new list, keeping the search text.
 * `onChange(person, role, select)`: someone chose another role, '' to remove access.
 */
export function accessList(el, onChange) {
  let people = [];
  let isWhole = false;
  put(
    el,
    html`<h3>People with access<span data-count></span></h3>
      <label data-search hidden
        >Search by address<input name="find" type="search" autocomplete="off"
      /></label>
      <ul class="list">
        <li><span class="muted">Checking who has access…</span></li>
      </ul>
      <button class="btn" data-all hidden>Show all</button>`,
  );
  const find = $('input', el);
  const draw = () => {
    const isLong = people.length > LONG;
    const isSearching = isLong && find.value.trim() !== '';
    const isShort = isLong && !isWhole && !isSearching;
    const found = isSearching ? people.filter(({ email }) => matcher(find.value)(email)) : people;
    const shown = isShort ? people.slice(0, SHOWN_FIRST) : found;
    $('[data-count]', el).textContent = ` (${people.length})`;
    $('[data-search]', el).hidden = !isLong;
    $('[data-all]', el).hidden = !isShort;
    put(
      $('ul', el),
      shown.length ? shown.map(accessRow) : html`<li><span class="muted">No such address.</span></li>`,
    );
  };
  find.oninput = draw;
  $('ul', el).onchange = async ({ target }) => {
    const person = people.find(({ id }) => id === target.dataset.role);
    await onChange(person, target.value, target);
    draw(); // when nothing changed after all, the previous role comes back
  };
  onButtons(el, {
    all: () => {
      isWhole = true;
      draw();
      find.focus({ preventScroll: true });
    },
  });
  return (access) => {
    people = inOrder(access);
    draw();
  };
}
