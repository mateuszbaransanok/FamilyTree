// Brings the fields from person-fields.js to life: whatever is typed, pinned or uploaded goes to `state`.
import { fieldOf, gravePinOf, gravePinPatch } from '../data/fields.js';
import { readDate, showDate, yearOf } from '../family/dates.js';
import { guessSex } from '../family/guess-sex.js';
import { fullName, knownName } from '../family/names.js';
import { surnameAfter } from '../family/surnames.js';
import { letter } from '../files/letter.js';
import { shareTarget } from '../files/share-on-save.js';
import { tr } from '../i18n/i18n.js';
import { fullEmail } from '../lib/text.js';
import { connectPlaceField } from '../map/place-field.js';
import { placeDialog } from '../map/place-dialog.js';
import { avatar } from '../ui/avatar.js';
import { cropDialog } from '../ui/crop-dialog.js';
import { $, $$, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { keepEmailText } from '../ui/form.js';
import { photoUrl, shrink, toDataUrl } from '../ui/images.js';
import { connectDateField } from './date-field.js';
import { birthNameFor, connectNameField } from './name-hints.js';
import { gravePhotoMark, gravePinMark } from './person-fields.js';

const GRAVE_PHOTO_SIZE = 800;

const NAME_FIELDS = ['first_name', 'last_name'];

/** `files`: gives the IDs of the files with the person, `parents`: gives the biological parents known so far. `isNew`: the heading says so while the name is empty. `whenEmpty` gives what an emptied text field stands for. `onChange` gets the name of the changed field, `onSelect` any other input that was changed. */
export function personForm(
  el,
  app,
  state,
  {
    isNew = false,
    files,
    parents = () => [],
    whenEmpty = () => '',
    onChange = () => {},
    onSelect = () => {},
  },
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
  const drawShare = () => {
    const row = $('[data-share]', el);
    if (!row) return;
    const target = shareTarget(app, values, files());
    row.hidden = !target;
    $('[data-share-files]', row).textContent = target?.files.map(({ name }) => name).join(', ') ?? '';
    $$('[data-share-chosen]', row).forEach((part) => {
      part.hidden = !values.share;
    });
    const text = inputs.shareMessage;
    if (target && !values.shareMessage && text !== document.activeElement)
      text.value = letter(target.files, [values.share || 'writer']);
  };
  // ---- Changes ----
  const setText = (field, text) => {
    inputs[field].value = values[field] = text;
    if (NAME_FIELDS.includes(field)) drawName();
    drawShare();
  };
  const suggestSex = () => {
    // A surname filled in after a parent says nothing about the sex of the child.
    const isTyped = values.last_name !== state.filled?.last_name;
    const known = isTyped ? values : { ...values, last_name: '' };
    const sex = guessSex(known, [...ix.byId.values()]);
    if (!canGuessSex || sex === values.sex) return;
    values.sex = sex;
    [...inputs.sex].find((input) => input.value === sex).checked = true;
    drawShare();
    onChange('sex');
  };
  /** Once a woman's surname changes, the one she had before is her birth surname, unless someone typed another one. A new person had the one of the parents. */
  let autoBirthName = '';
  const fillBirthName = () => {
    if (values.birth_name && values.birth_name !== autoBirthName) return;
    const before = isNew ? surnameAfter(parents(), values.sex)?.surname : initial.last_name;
    const birthName = birthNameFor(values, parents(), before);
    if (birthName === values.birth_name) return;
    autoBirthName = birthName;
    fill('birth_name', birthName);
  };
  /** Whatever format was typed, the field shows the usual one. An unclear date stays as typed. */
  const tidyDate = (input) => {
    const date = readDate(input.value);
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
    if (name === 'account') keepEmailText(target);
    if (name === 'share' || name === 'shareRole') {
      values.share = inputs.share.checked ? inputs.shareRole.value : '';
      drawShare();
      onChange('share');
      return;
    }
    if (type === 'file' || !(name in values)) return;
    if (type === 'checkbox') values[name] = target.checked;
    else values[name] = target.value || (type === 'radio' ? '' : whenEmpty(name));
    if (name === 'sex') canGuessSex = false;
    if (name === 'deceased') drawDeath();
    if (NAME_FIELDS.includes(name)) drawName();
    drawShare();
    onChange(fieldOf(name));
  };
  el.onchange = ({ target }) => {
    if (target.type === 'file') busy(null, () => setPhoto(target.name, target));
    if ('sameGrave' in target.dataset && target.value) copyGrave(target.value);
    if (target.name === 'birth_date' || target.name === 'death_date') tidyDate(target);
    if (target.name === 'account' && fullEmail(target.value) !== target.value)
      fill('account', fullEmail(target.value));
    if (NAME_FIELDS.includes(target.name)) suggestSex();
    if (NAME_FIELDS.includes(target.name) || target.name === 'sex') fillBirthName();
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
        if (!NAME_FIELDS.includes(name)) return;
        suggestSex();
        fillBirthName();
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
  drawShare();
  return {
    drawFace,
    drawGravePhoto,
    drawDeath,
    drawShare,
    setGravePin,
    setText,
    openGraveMap: () =>
      placeDialog({
        name: values.cemetery,
        at: gravePinOf(values),
        people: () => ix.byId.values(),
        onDone: setGravePin,
      }),
  };
}
