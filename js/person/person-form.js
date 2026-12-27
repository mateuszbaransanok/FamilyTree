// Brings the fields from person-fields.js to life: whatever is typed, pinned or uploaded goes to `state`.
import { gravePinOf, gravePinPatch } from '../data/fields.js';
import { parseDate, showDate } from '../family/dates.js';
import { guessSex } from '../family/guess-sex.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { connectPlaceField } from '../map/place-field.js';
import { placeDialog } from '../map/place-dialog.js';
import { avatar } from '../ui/avatar.js';
import { cropDialog } from '../ui/crop-dialog.js';
import { $, $$, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { photoUrl, shrink, toDataUrl } from '../ui/images.js';
import { fieldOf } from './labels.js';
import { gravePhotoMark, gravePinMark } from './person-fields.js';

const GRAVE_PHOTO_SIZE = 800;

/** `namePlaceholder`: the heading while the name is empty. `onChange` gets the name of the changed field, `onSelect` any other input that was changed. */
export function personForm(el, { ix }, state, { namePlaceholder, onChange = () => {}, onSelect = () => {} }) {
  const { base, values, newPhotos, initial } = state;
  const inputs = $('form', el).elements;
  let canGuessSex = !values.sex;

  // ---- Refreshing parts ----
  const drawFace = () =>
    put(
      $('[data-face]', el),
      avatar(values.first_name ? values : base, photoUrl(newPhotos.photo || values.photo)),
    );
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

  // ---- Changes ----
  const suggestSex = () => {
    const sex = guessSex(values, [...ix.byId.values()]);
    if (!canGuessSex || sex === values.sex) return;
    values.sex = sex;
    [...inputs.sex].find((input) => input.value === sex).checked = true;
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
    if (name === 'first_name' || name === 'last_name') {
      $('[data-name]', el).textContent = fullName(values) || namePlaceholder;
      if (!newPhotos.photo && !values.photo) drawFace();
    }
    onChange(fieldOf(name));
  };
  el.onchange = ({ target }) => {
    if (target.type === 'file') busy(null, () => setPhoto(target.name, target));
    if ('sameGrave' in target.dataset && target.value) copyGrave(target.value);
    if (target.name === 'birth_date' || target.name === 'death_date') tidyDate(target);
    if (target.name === 'first_name' || target.name === 'last_name') suggestSex();
    onSelect(target);
  };

  for (const place of $$('.place', el)) {
    const { name } = $('input', place);
    connectPlaceField(place, {
      people: () => ix.byId.values(),
      onPick: (text) => {
        values[name] = text;
        onChange(name);
      },
    });
  }

  drawFace();
  drawGravePhoto();
  drawDeath();
  drawGravePin();
  return {
    drawFace,
    drawGravePhoto,
    drawDeath,
    setGravePin,
    openGraveMap: () =>
      placeDialog({
        name: values.cemetery,
        at: gravePinOf(values),
        people: () => ix.byId.values(),
        onDone: setGravePin,
      }),
  };
}
