// People with access to a file: a part of the sharing dialog. A long list starts short and gets a search.
import { matcher } from '../lib/text.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { ROLE_NAMES } from './roles.js';

const LONG = 8;
const SHOWN_FIRST = 5;

const accessRow = ({ id, email, role }) =>
  html`<li>
    <div><b>${email}</b><small>${ROLE_NAMES[role]}</small></div>
    ${
      role !== 'owner' &&
      html`<button class="btn quiet" data-revoke="${id}" data-email="${email}">Remove</button>`
    }
  </li>`;

/** The owner first, then by address. */
const inOrder = (people) =>
  [...people].sort((a, b) => (b.role === 'owner') - (a.role === 'owner') || a.email.localeCompare(b.email));

/** Fills `el`. Returns a function that shows a new list, keeping the search text. */
export function accessList(el) {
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
