// Choosing the right town from those with the same name. Its full name goes to the field.
import { clean } from '../lib/text.js';
import { dialog } from '../ui/dialog.js';
import { $, focusWithMouse, html, onButtons } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { icon } from '../ui/icons.js';
import { remember } from './places.js';
import { listTowns } from './town-list.js';

const content = (title, typed) =>
  html`<h2>${title}</h2>
    <form class="search-line" novalidate>
      <label
        >Town<input
          name="town"
          value="${typed}"
          maxlength="120"
          autocomplete="off"
          placeholder="e.g. Newtown"
      /></label>
      <button class="btn primary">${icon('search')} Search</button>
    </form>
    <ul class="rel twins found" aria-live="polite"></ul>
    <p class="hint">
      Too many places? Add the county, e.g. “Newtown, Powys”. Data: ©
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>
    </p>`;

/** `typed`: what is in the field so far. `onPick` gets the full name. */
export function townDialog({ title, typed, onPick }) {
  const el = dialog(content(title, clean(typed)), { className: 'wide' });
  const form = $('form', el);
  const input = form.elements.town;
  const list = $('.found', el);
  let towns = [];

  form.onsubmit = (event) => {
    event.preventDefault();
    const text = clean(input.value);
    if (!text) return;
    busy($('button.primary', form), async () => {
      towns = await listTowns(list, text);
    });
  };
  onButtons(el, {
    town: (i) => {
      const { town, text, at } = towns[i];
      if (text === town) remember(text, at);
      onPick(text);
      el.close();
    },
  });
  if (input.value) form.requestSubmit();
  else focusWithMouse(input);
}
