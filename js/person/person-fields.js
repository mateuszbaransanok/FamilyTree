// The fields about one person, the same when editing the card and when adding someone. person-form.js brings them to life.
// `state`: { base, values, newPhotos }, `choice(field)`: what to show below a field when files differ.
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { sexField, textField } from '../ui/form.js';
import { icon } from '../ui/icons.js';
import { LABELS } from './labels.js';

/** `title`: the heading with the name, marked with data-name. */
export function personHeader({ base }, title) {
  const label = base.photo ? tr`Change photo` : tr`Add photo`;
  return html`<header class="person-head">
    <label class="file face" title="${label}"
      ><span data-face></span><i>${icon('camera')}</i
      ><input type="file" name="photo" accept="image/*" aria-label="${label}"
    /></label>
    <div>
      ${title}
      <p>Click the circle to ${base.photo ? tr`change` : tr`add`} the photo</p>
    </div>
  </header>`;
}

/** `relatives`: IDs of people whose grave this could also be. */
function sameGraveField({ ix }, relatives) {
  const buried = [...new Set(relatives)].map((id) => ix.byId.get(id)).filter((p) => p.grave_lat != null);
  return (
    buried.length > 0 &&
    html`<label
      >Same grave as<select data-same-grave>
        <option value="">Choose a relative…</option>
        ${buried.map((p) => html`<option value="${p.id}">${fullName(p)}</option>`)}
      </select></label
    >`
  );
}

const gravePhotoField = html`<label class="file photo-field"
  >${LABELS.grave_photo}<span class="btn" data-grave-photo></span
  ><input type="file" name="grave_photo" accept="image/*"
/></label>`;

/** What the field shows: a thumbnail of the photo, if there is one, and what a click does. */
export const gravePhotoContent = (url) =>
  html`${url ? html`<img src="${url}" alt="" />` : icon('camera')}${url ? tr`Change photo` : tr`Add photo`}`;

/** The name of a place with a search for the right town. `more`: other buttons and notes. */
function placeField({ values }, choice, field, hint, more = '') {
  const label = tr`Find the town`;
  return html`<div class="place">
      ${textField(field, LABELS[field], values[field], { hint })}
      <button type="button" class="icon" data-find-town="${field}" aria-label="${label}" title="${label}">
        ${icon('search')}
      </button>
      ${more}
    </div>
    ${choice(field)}`;
}

/** Only a grave can also have an exact spot on the map. */
function burialField(state, choice) {
  const label = tr`Mark the grave on the map`;
  const pin = html`<button type="button" class="icon" data-grave-pin aria-label="${label}" title="${label}">
      ${icon('pin')}
    </button>
    <small data-grave-at></small>`;
  return html`${placeField(state, choice, 'cemetery', tr`town or cemetery`, pin)} ${choice('grave_pin')}`;
}

const deathFields = (app, state, choice, relatives) =>
  html`<div class="fields" data-dead hidden>
    ${textField('death_date', LABELS.death_date, state.values.death_date, { hint: tr`day.month.year` })}
    ${choice('death')} ${burialField(state, choice)} ${sameGraveField(app, relatives)} ${gravePhotoField}
    ${choice('grave_photo')}
  </div>`;

const accountField = ({ values }, choice) =>
  html`<div class="fields" data-account>
    ${textField('account', LABELS.account, values.account, { hint: tr`e-mail address`, type: 'email' })}
    ${choice('account')}
    <p class="hint">
      When this person signs in, the tree opens on them. The address alone gives no access to the file. You
      give it in the “Files” window.
    </p>
  </div>`;

export function personFields(app, state, { relatives = [], hasAccount = true, choice = () => '' } = {}) {
  const { values } = state;
  return html`<section>
    <h3>Basic details</h3>
    ${hasAccount && accountField(state, choice)}
    ${textField('first_name', LABELS.first_name, values.first_name)} ${choice('first_name')}
    ${textField('last_name', LABELS.last_name, values.last_name)} ${choice('last_name')}
    ${textField('maiden_name', LABELS.maiden_name, values.maiden_name)} ${choice('maiden_name')}
    ${sexField(values.sex)} ${choice('sex')}
    ${textField('birth_date', LABELS.birth_date, values.birth_date, { hint: tr`day.month.year` })}
    ${choice('birth_date')} ${placeField(state, choice, 'birth_place', tr`town`)}
    ${placeField(state, choice, 'address', tr`town or address`)}
    <label class="switch"
      ><input type="checkbox" name="deceased" ${values.deceased && html`checked`} />Deceased</label
    >
    ${deathFields(app, state, choice, relatives)}
    <label>Note<textarea name="bio" rows="3" maxlength="4000">${values.bio}</textarea></label>
    ${choice('bio')}
  </section>`;
}
