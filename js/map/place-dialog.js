// The optional exact spot of a grave. Without it the map shows the town found by name.
import { parsePin, showPin } from '../data/fields.js';
import { tr } from '../i18n/i18n.js';
import { clean } from '../lib/text.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { showError } from '../ui/feedback.js';
import { textField } from '../ui/form.js';
import { icon } from '../ui/icons.js';
import { hintList } from '../ui/suggestions.js';
import { loadLeaflet } from './leaflet.js';
import { pinPicker } from './pin-picker.js';
import { connectPlaceField } from './place-field.js';
import { recall, seek } from './places.js';

const townSearch = html`<div class="find" data-town-search>
  ${icon('search')}<input
    type="search"
    placeholder="Find a town"
    aria-label="Find a town"
    autocomplete="off"
  />
  ${hintList}
</div>`;

const content = (at) =>
  html`<h2>Grave on the map</h2>
    <p class="muted">Find the town, zoom in and click the exact place of the grave.</p>
    <div class="map-box">
      <div class="pick"></div>
      ${townSearch}
    </div>
    <div class="map-info" role="status"></div>
    <form novalidate>
      ${textField('at', tr`Coordinates`, showPin(at), { hint: tr`e.g. 51.1079, 17.0385` })}
      <p class="err" role="alert" hidden></p>
      <div class="pair">
        <button type="button" class="btn" data-locate>${icon('locate')}<span>I’m here now</span></button>
        <button type="button" class="btn" data-clear ${!at && html`disabled`}>
          ${icon('trash')}<span>Remove pin</span>
        </button>
      </div>
      <div class="actions">
        <button type="button" class="btn" data-close>Cancel</button>
        <button class="btn primary">Done</button>
      </div>
    </form>`;

/** `name`: the place of burial, `at`: the pin so far, `people`: their places are suggested. `onDone` gets the new pin or null. */
export async function placeDialog({ name: typed, at, people, onDone }) {
  await loadLeaflet();
  const el = dialog(content(at), { className: 'wide' });
  const input = $('form', el).elements.at;
  const showInfo = (info) => put($('.map-info', el), info);
  const picker = pinPicker($('.pick', el), at, (next) => {
    input.value = showPin(next);
    $('[data-clear]', el).disabled = !next;
    showInfo('');
    showError(el, '');
  });

  const showTown = (name) => {
    const found = recall()[name];
    if (!found) {
      showInfo(html`<p class="muted">${tr`not found: ${name}`}</p>`);
      return;
    }
    picker.showTown(found);
    showInfo(
      !input.value && html`<p class="muted">The pale pin shows the place found by name. It is not saved.</p>`,
    );
  };
  const findTown = async (name) => {
    if (Object.hasOwn(recall(), name)) {
      showTown(name);
      return;
    }
    showInfo(html`<p class="muted">Looking for the place on the map…</p>`);
    try {
      await seek([name], () => false);
      if (el.isConnected) showTown(name);
    } catch (error) {
      console.warn(error);
      showInfo(html`<p class="err">Some places could not be checked. Try again in a moment.</p>`);
    }
  };

  const search = $('[data-town-search]', el);
  $('input', search).onkeydown = ({ key }) => {
    if (key === 'Enter') $('button', search)?.click();
  };
  connectPlaceField(search, { people, onPick: findTown });

  input.onchange = () => {
    const next = parsePin(clean(input.value));
    if (next) picker.set(next);
    else if (!clean(input.value)) picker.clear();
  };
  onButtons(el, {
    locate: (_, button) => picker.locate(button),
    clear: () => picker.clear(),
  });
  $('form', el).onsubmit = (event) => {
    event.preventDefault();
    const text = clean(input.value);
    const next = parsePin(text);
    if (text && !next) {
      showError(el, tr`These coordinates are not clear. Enter e.g. 51.1079, 17.0385.`, input);
      return;
    }
    onDone(next);
    el.close();
  };
  el.addEventListener('close', () => picker.remove());

  const name = clean(typed);
  if (name && !at) findTown(name);
}
