// Brings the fields from person-fields.js to life: whatever is typed, pinned or uploaded goes to `state`.
import { gravePinOf, gravePinPatch } from '../data/fields.js';
import { parseDate, showDate, yearOf } from '../family/dates.js';
import { guessSex } from '../family/guess-sex.js';
import { fullName, knownName } from '../family/names.js';
import { surnameAfter } from '../family/surnames.js';
import { canShareWith, shareWith } from '../files/share-with.js';
import { tr } from '../i18n/i18n.js';
import { fullEmail, isEmail, lower } from '../lib/text.js';
import { connectPlaceField } from '../map/place-field.js';
import { placeDialog } from '../map/place-dialog.js';
import { avatar } from '../ui/avatar.js';
import { cropDialog } from '../ui/crop-dialog.js';
import { $, $$, focusWithMouse, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { photoUrl, shrink, toDataUrl } from '../ui/images.js';
import { connectDateField } from './date-field.js';
import { fieldOf, sourced } from './labels.js';
import { connectNameField } from './name-hints.js';
import { gravePhotoMark, gravePinMark } from './person-fields.js';

const GRAVE_PHOTO_SIZE = 800;

const NAME_FIELDS = ['first_name', 'last_name'];

const SURNAME_AFTER = { M: tr`Surname after the father`, F: tr`Surname after the mother` };

/** What one click can put in an empty field: { value, source }. */
const INSERTS = {
  account: (app, { base }) => {
    const { me } = app.access;
    return (!me || me === base.id) && { value: app.store.email, source: tr`My e-mail address` };
  },
  birth_name: (_, { values }, parents) => {
    const { surname, parent } = surnameAfter(parents, values.sex) || {};
    if (!surname) return null;
    return { value: surname, source: SURNAME_AFTER[parent.sex] || tr`Surname after the parent` };
  },
};

/** `parents`: gives the biological parents known so far. `isNew`: the heading says so while the name is empty. `onChange` gets the name of the changed field, `onSelect` any other input that was changed. */
export function personForm(
  el,
  app,
  state,
  { isNew = false, parents = () => [], onChange = () => {}, onSelect = () => {} },
) {
  const { ix } = app;
  const { values, newPhotos, initial } = state;
  const inputs = $('form', el).elements;
  let canGuessSex = !values.sex;

  // ---- Refreshing parts ----
  const drawFace = () => put($('[data-face]', el), avatar(values, photoUrl(newPhotos.photo || values.photo)));
  const drawGravePhoto = () =>
    put($('[data-grave-photo]', el), gravePhotoMark(photoUrl(newPhotos.grave_photo || values.grave_photo)));
  const drawDeath = () => {
    $('[data-dead]', el).hidden = !values.deceased;
    const account = $('[data-account]', el);
    if (account) account.hidden = values.deceased && !values.account;
  };
  const drawGravePin = () => {
    const isSet = !!gravePinOf(values);
    put($('[data-grave-mark]', el), gravePinMark(isSet));
    $('[data-grave-pin]', el).title = isSet
      ? tr`The grave is marked on the map. Click to see or change it.`
      : tr`Mark the grave on the map`;
  };
  const drawName = () => {
    $('[data-name]', el).textContent = isNew && !knownName(values) ? tr`New person` : fullName(values);
    if (!newPhotos.photo && !values.photo) drawFace();
  };
  const insertOf = (field) => !values[field] && INSERTS[field](app, state, parents());
  const drawInserts = () => {
    for (const button of $$('[data-insert]', el)) {
      const insert = insertOf(button.dataset.insert);
      button.hidden = !insert;
      put(button, insert && sourced(insert.source, insert.value));
    }
    const share = $('[data-share-with]', el);
    const email = lower(values.account);
    if (share) share.hidden = !isEmail(email) || !canShareWith(app, email);
  };

  // ---- Changes ----
  const setText = (field, text) => {
    inputs[field].value = values[field] = text;
    if (NAME_FIELDS.includes(field)) drawName();
    drawInserts();
  };
  const suggestSex = () => {
    // A surname filled in after a parent says nothing about the sex of the child.
    const isTyped = values.last_name !== state.filled?.last_name;
    const known = isTyped ? values : { ...values, last_name: '' };
    const sex = guessSex(known, [...ix.byId.values()]);
    if (!canGuessSex || sex === values.sex) return;
    values.sex = sex;
    [...inputs.sex].find((input) => input.value === sex).checked = true;
    drawInserts();
    onChange('sex');
  };
  /** Whatever format was typed, the field shows the usual one. An unclear date stays as typed. */
  const tidyDate = (input) => {
    const date = parseDate(input.value);
    if (date) input.value = values[input.name] = showDate(date);
  };
  const setGravePin = (at) => {
    Object.assign(values, gravePinPatch(at));
    drawGravePin();
    onChange('grave_pin');
  };
  const copyGrave = (other) => {
    const { cemetery } = ix.byId.get(other);
    if (!values.cemetery) inputs.cemetery.value = values.cemetery = cemetery || '';
    setGravePin(gravePinOf(ix.byId.get(other)));
  };
  const setPhoto = async (field, input) => {
    let [file] = input.files;
    if (!file) return;
    if (field === 'photo') {
      input.value = ''; // so that the same photo can be chosen and cropped again
      file = await cropDialog(file);
      if (!file) return;
    } else file = await shrink(file, GRAVE_PHOTO_SIZE);
    newPhotos[field] = await toDataUrl(file);
    values[field] = initial[field];
    if (field === 'photo') drawFace();
    else drawGravePhoto();
    onChange(field);
  };

  // ---- Events ----
  el.oninput = ({ target }) => {
    const { name, type } = target;
    if (type === 'file' || !(name in values)) return;
    values[name] = type === 'checkbox' ? target.checked : target.value;
    if (name === 'sex') canGuessSex = false;
    if (name === 'deceased') drawDeath();
    if (NAME_FIELDS.includes(name)) drawName();
    drawInserts();
    onChange(fieldOf(name));
  };
  el.onchange = ({ target }) => {
    if (target.type === 'file') busy(null, () => setPhoto(target.name, target));
    if ('sameGrave' in target.dataset && target.value) copyGrave(target.value);
    if (target.name === 'birth_date' || target.name === 'death_date') tidyDate(target);
    if (target.name === 'account' && fullEmail(target.value) !== target.value)
      fill('account', fullEmail(target.value));
    if (NAME_FIELDS.includes(target.name)) suggestSex();
    onSelect(target);
  };

  for (const place of $$('[data-place]', el)) {
    const { name } = $('input', place);
    connectPlaceField(place, {
      people: () => ix.byId.values(),
      onPick: (text) => {
        values[name] = text;
        onChange(name);
      },
    });
  }

  const fill = (field, text) => {
    setText(field, text);
    onChange(field);
  };
  for (const root of $$('[data-family-name]', el)) {
    const { name } = $('input', root);
    connectNameField(root, {
      people: () => ix.byId.values(),
      sexOf: () => values.sex,
      onPick: (text) => {
        fill(name, text);
        if (NAME_FIELDS.includes(name)) suggestSex();
      },
    });
  }
  for (const root of $$('[data-date]', el)) {
    const { name } = $('input', root);
    connectDateField(root, {
      firstYear: () => name === 'death_date' && yearOf(values.birth_date),
      onPick: (text) => fill(name, text),
    });
  }

  drawFace();
  drawGravePhoto();
  drawDeath();
  drawGravePin();
  drawInserts();
  return {
    drawFace,
    drawGravePhoto,
    drawDeath,
    drawInserts,
    setGravePin,
    setText,
    insert: (field) => {
      fill(field, insertOf(field).value);
      focusWithMouse(inputs[field]);
    },
    shareWith: () => shareWith(app, lower(values.account)),
    openGraveMap: () =>
      placeDialog({
        name: values.cemetery,
        at: gravePinOf(values),
        people: () => ix.byId.values(),
        onDone: setGravePin,
      }),
  };
}
