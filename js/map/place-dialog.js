// The optional exact spot of a grave. Without it the map shows the town found by name.
import { parsePin, showPin } from '../data/fields.js';
import { tr } from '../i18n/i18n.js';
import { clean } from '../lib/text.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { showError } from '../ui/feedback.js';
import { textField } from '../ui/form.js';
import { icon } from '../ui/icons.js';
import { loadLeaflet } from './leaflet.js';
import { pinPicker } from './pin-picker.js';
import { recall, seek } from './places.js';

const content = (title, name, at) =>
  html`<h2>${title}</h2>
    ${name && html`<p><b>${name}</b></p>`}
    <p class="muted">The coordinates are optional. Click the map to set the exact place.</p>
    <div class="pick"></div>
    <div class="map-info" role="status"></div>
    <form novalidate>
      ${textField('at', tr`Coordinates`, showPin(at), { hint: tr`e.g. 51.1079, 17.0385` })}
      <p class="err" role="alert" hidden></p>
      <div class="actions">
        <button type="button" class="btn" data-locate>${icon('pin')} I’m here now</button>
        <button type="button" class="btn quiet" data-clear>Remove pin</button>
        <button class="btn primary">Set</button>
      </div>
    </form>`;

/** `name`: what is typed in the field, `at`: the pin so far. `onDone` gets the new pin or null. */
export async function placeDialog({ title, name: typed, at, onDone }) {
  await loadLeaflet();
  const name = clean(typed);
  const el = dialog(content(title, name, at), { className: 'wide' });
  const input = $('form', el).elements.at;
  const showInfo = (info) => put($('.map-info', el), info);
  const picker = pinPicker($('.pick', el), at, (next) => {
    input.value = showPin(next);
    showInfo('');
    showError(el, '');
  });

  const showTown = () => {
    const found = recall()[name];
    if (input.value) return;
    if (!found) {
      showInfo(html`<p class="muted">${tr`not found: ${name}`}</p>`);
      return;
    }
    picker.showTown(found);
    showInfo(html`<p class="muted">The pale pin shows the place found by name. It is not saved.</p>`);
  };
  const seekTown = async () => {
    showInfo(html`<p class="muted">Looking for the place on the map…</p>`);
    try {
      await seek([name], () => false);
      if (el.isConnected) showTown();
    } catch (error) {
      console.warn(error);
      showInfo(html`<p class="err">Some addresses could not be checked. Try again in a moment.</p>`);
    }
  };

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

  if (at || !name) return;
  if (Object.hasOwn(recall(), name)) showTown();
  else seekTown();
}
