// The fields about one person, the same when editing the card and when adding someone. person-form.js brings them to life.
// `state`: { base, values, newPhotos }, `choice(field)`: what to show below a field when files differ.
import { fullName } from '../family/names.js';
import { ROLE_OPTIONS } from '../files/roles.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { sexField, smallSwitch, textField } from '../ui/form.js';
import { icon } from '../ui/icons.js';
import { hintList } from '../ui/suggestions.js';
import { calendar } from './date-field.js';
import { withChoice } from './conflict-choice.js';
import { LABELS } from './labels.js';

/** What the camera does. */
export const faceTexts = (hasPhoto) =>
  hasPhoto
    ? { label: tr`Change photo`, hint: tr`Click the camera to change the photo` }
    : { label: tr`Add photo`, hint: tr`Click the camera to add a photo` };

/** A bin in the frame of the photo. Shows only when there is one. */
const removePhotoButton = (field, label) =>
  html`<button
    type="button"
    class="photo-bin"
    data-remove-photo="${field}"
    title="${label}"
    aria-label="${label}"
    hidden
  >
    ${icon('trash')}
  </button>`;

/** The photo leads to the person in the tree, as the card may cover them or they may be far away. */
export const findButton = (content) =>
  html`<button type="button" class="to-tree" data-find title="Show in the tree">${content}</button>`;

/** `title`: the heading with the name, marked with data-name. `isInTree`: false for someone who is only being added. */
export function personHeader({ base }, title, { isInTree = false } = {}) {
  const face = html`<span data-face></span>`;
  const { label, hint } = faceTexts(base.photo);
  return html`<header class="person-head">
    <div class="with-bin">
      ${isInTree ? findButton(face) : face}
      <label class="file camera" title="${label}"
        >${icon('camera')}<input type="file" name="photo" accept="image/*" aria-label="${label}" /></label
      >${removePhotoButton('photo', tr`Remove the photo of the person`)}
    </div>
    <div>
      ${title}
      <p data-face-hint>${hint}</p>
      <button type="button" class="btn google-photo" data-google-photo hidden>
        <img alt="" /><span>Use the photo from Google</span>
      </button>
    </div>
  </header>`;
}

/** `relatives`: IDs of people whose grave this could also be. */
function sameGraveField({ ix }, relatives) {
  const buried = [...new Set(relatives)].map((id) => ix.byId.get(id)).filter((p) => p.grave_lat != null);
  return (
    buried.length > 0 &&
    html`<label
      >Same grave as<drop-list data-same-grave>
        <option value="">Choose a relative…</option>
        ${buried.map((p) => html`<option value="${p.id}">${fullName(p)}</option>`)}
      </drop-list></label
    >`
  );
}

/** A thumbnail of the photo of the grave, if there is one. */
export const gravePhotoMark = (url) => (url ? html`<img src="${url}" alt="" />` : icon('camera'));

/** Shows whether the grave is already marked on the map. */
export const gravePinMark = (isSet) => (isSet ? html`<b>${icon('pinSet')}</b>` : icon('pin'));

/** A place with suggestions while typing. */
const placeField = ({ values }, choice, field) =>
  withChoice(
    html`<div class="hinted" data-place>
      ${textField(field, LABELS[field], values[field], { hint: tr`town` })}${hintList}
    </div>`,
    choice(field),
  );

/** A name with suggestions from the family. */
const nameField = ({ values }, choice, field) =>
  withChoice(
    html`<div class="hinted" data-family-name>
      ${textField(field, LABELS[field], values[field])}${hintList}
    </div>`,
    choice(field),
  );

/** A date to type or to choose from the calendar. */
const dateField = ({ values }, field, choice) =>
  withChoice(
    html`<div class="hinted" data-date>
      ${textField(field, LABELS[field], values[field], { hint: tr`date or year` })}${calendar}
    </div>`,
    choice,
  );

/** Only a grave can also have a photo and an exact spot on the map. */
const graveButtons = (choice) =>
  html`<div>
      <div class="pair">
        <div class="with-bin">
          <label class="btn file" title="Photo of the grave"
            ><i data-grave-photo></i><span>Photo</span
            ><input type="file" name="grave_photo" accept="image/*" /></label
          >${removePhotoButton('grave_photo', tr`Remove the photo of the grave`)}
        </div>
        <button type="button" class="btn" data-grave-pin><i data-grave-mark></i><span>Location</span></button>
      </div>
    </div>
    ${choice('grave_photo')} ${choice('grave_pin')}`;

const deathFields = (app, state, choice, relatives) =>
  html`<div class="fields" data-dead hidden>
    ${dateField(state, 'death_date', choice('death'))} ${placeField(state, choice, 'cemetery')}
    ${graveButtons(choice)} ${sameGraveField(app, relatives)}
  </div>`;

const accountField = ({ values }, choice) =>
  html`<div class="fields" data-account>
    ${withChoice(
      html`<div class="hinted">
        ${textField('account', LABELS.account, values.account, { hint: tr`e-mail address`, type: 'email' })}
      </div>`,
      choice('account'),
    )}
    <div class="sharing" data-share hidden>
      <div>
        <label class="check"
          ><input type="checkbox" name="share" ${values.share && html`checked`} />Share the files</label
        >
        <help-tip
          >After you save, Google sends an invitation to this address. Someone who already has access gets no
          message, only the permissions chosen here. To take access away, choose “Share” in “Files”.</help-tip
        >
        <div data-share-chosen hidden>
          ${smallSwitch('shareRole', tr`They can`, ROLE_OPTIONS, values.share || 'writer')}
        </div>
      </div>
      <small data-share-files></small>
      <details data-share-chosen hidden>
        <summary>Text of the invitation</summary>
        <textarea name="shareMessage" rows="12" maxlength="1500" aria-label="Text of the invitation">
${values.shareMessage}</textarea>
      </details>
    </div>
  </div>`;

export function personFields(app, state, { relatives = [], hasAccount = true, choice = () => '' } = {}) {
  const { values } = state;
  return html`<section>
    <h3>Basic details</h3>
    ${hasAccount && accountField(state, choice)} ${nameField(state, choice, 'first_name')}
    ${nameField(state, choice, 'last_name')} ${nameField(state, choice, 'birth_name')}
    ${withChoice(sexField(values.sex), choice('sex'))} ${dateField(state, 'birth_date', choice('birth_date'))}
    ${placeField(state, choice, 'birth_place')} ${placeField(state, choice, 'address')}
    ${withChoice(
      html`<label class="switch"
        ><input type="checkbox" name="deceased" ${values.deceased && html`checked`} />Deceased</label
      >`,
      choice('deceased'),
    )}
    ${deathFields(app, state, choice, relatives)}
    ${withChoice(
      html`<label>Note<textarea name="bio" rows="3" maxlength="4000">${values.bio}</textarea></label>`,
      choice('bio'),
    )}
  </section>`;
}
