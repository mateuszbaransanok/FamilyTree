// Brings the fields from person-fields.js to life: whatever is typed, pinned or uploaded goes to `state`.
import { fieldOf, gravePinOf, gravePinPatch } from '../data/fields.js';
import { readDate, showDate, yearOf } from '../family/dates.js';
import { guessSex } from '../family/guess-sex.js';
import { fullName, knownName } from '../family/names.js';
import { surnameAfterFather } from '../family/surnames.js';
import { letter } from '../files/letter.js';
import { shareTarget } from '../files/share-on-save.js';
import { tr } from '../i18n/i18n.js';
import { fullEmail, namesOfFiles } from '../lib/text.js';
import { connectPlaceField } from '../map/place-field.js';
import { placeDialog } from '../map/place-dialog.js';
import { avatar } from '../ui/avatar.js';
import { cropDialog } from '../ui/crop-dialog.js';
import { $, $$, put } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { keepEmailText, warnField } from '../ui/form.js';
import { photoUrl, toDataUrl } from '../ui/images.js';
import { diesTooEarly } from './age-check.js';
import { connectDateField } from './date-field.js';
import { birthNameFor, connectNameField } from './name-hints.js';
import { offerGooglePhoto } from './google-photo.js';
import { faceTexts, gravePhotoMark, gravePinMark } from './person-fields.js';

const NAME_FIELDS = ['first_name', 'last_name'];
const DATE_FIELDS = ['birth_date', 'death_date'];

/** `files`: gives the IDs of the files with the person, `parents`: gives the biological parents known so far, `dateTexts`: gives what is wrong with the dates. `isNew`: the heading says so while the name is empty. `isWaiting`: files differ in this photo or pin and nobody has chosen yet, so none is shown. `whenEmpty` gives what an emptied text field stands for. `onChange` gets the name of the changed field, `onSelect` any other input that was changed. */
export function personForm(
  el,
  app,
  state,
  {
    isNew = false,
    files,
    parents = () => [],
    dateTexts,
    isWaiting = () => false,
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
  const photoOf = (field) => (isWaiting(field) ? '' : newPhotos[field] || values[field]);
  const drawRemoving = (field) => {
    const button = $(`[data-remove-photo="${field}"]`, el);
    button.hidden = !photoOf(field);
    button.value = photoUrl(photoOf(field)); // so that a window asks before it closes with a new photo, see formState in js/ui/dialog.js
  };
  const drawFace = () => {
    const { label, hint } = faceTexts(photoOf('photo'));
    put($('[data-face]', el), avatar(values, photoUrl(photoOf('photo'))));
    inputs.photo.setAttribute('aria-label', label);
    inputs.photo.parentElement.title = label;
    $('[data-face-hint]', el).textContent = hint;
    drawRemoving('photo');
  };
  const drawGravePhoto = () => {
    put($('[data-grave-photo]', el), gravePhotoMark(photoUrl(photoOf('grave_photo'))));
    drawRemoving('grave_photo');
  };
  const drawDeath = () => {
    $('[data-dead]', el).hidden = !values.deceased;
    const account = $('[data-account]', el);
    if (account) account.hidden = values.deceased && !values.account;
  };
  const drawGravePin = () => {
    const isSet = !isWaiting('grave_pin') && !!gravePinOf(values);
    put($('[data-grave-mark]', el), gravePinMark(isSet));
    $('[data-grave-pin]', el).title = isSet
      ? tr`The grave is marked on the map. Click to see or change it.`
      : tr`Mark the grave on the map`;
  };
  const drawName = () => {
    $('[data-name]', el).textContent = isNew && !knownName(values) ? tr`New person` : fullName(values);
    if (!photoOf('photo')) drawFace();
  };
  const drawShare = () => {
    const row = $('[data-share]', el);
    if (!row) return;
    const target = shareTarget(app, values, files());
    row.hidden = !target;
    $('[data-share-files]', row).textContent = target ? namesOfFiles(target.files) : '';
    $$('[data-share-chosen]', row).forEach((part) => {
      part.hidden = !values.share;
    });
    const text = inputs.shareMessage;
    if (target && !values.shareMessage && text !== document.activeElement)
      text.value = letter(target.files, [values.share || 'writer']);
  };
  let typedDate = ''; // half of a date is always wrong, so its warning waits until someone leaves the field
  /** A triangle next to the name of each field with a date that cannot be right. */
  const drawDates = () => {
    if (typedDate) {
      warnField(inputs[typedDate], []);
      return;
    }
    const texts = dateTexts();
    const isWrong = diesTooEarly(values); // both dates get a red edge, as long as it lasts
    for (const name of DATE_FIELDS) warnField(inputs[name], texts[name], { isWrong });
  };
  const endTyping = () => {
    if (!typedDate) return;
    typedDate = '';
    drawDates();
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
  /** Once a woman's surname changes, her birth surname is the one of her father, unless someone typed another one. A new person had it at first. */
  let autoBirthName = '';
  const fillBirthName = () => {
    if (values.birth_name && values.birth_name !== autoBirthName) return;
    const before = isNew ? surnameAfterFather(parents(), values.sex) : initial.last_name;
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
  const drawPhoto = (field) => {
    if (field === 'photo') drawFace();
    else drawGravePhoto();
    onChange(field);
  };
  const setPhoto = async (field, input) => {
    const [file] = input.files;
    if (!file) return;
    input.value = ''; // so that the same photo can be chosen and cropped again
    const part = await cropDialog(file, field);
    if (!part) return;
    newPhotos[field] = await toDataUrl(part);
    values[field] = initial[field];
    drawPhoto(field);
  };
  let googleOffer = '';
  const offerGoogle = async () => {
    const button = $('[data-google-photo]', el);
    if (!button) return;
    const email = values.account || '';
    googleOffer = await offerGooglePhoto(button, app, {
      email,
      files: files?.() || [],
      current: () => photoOf('photo'),
    });
    if (email !== (values.account || '')) button.hidden = true; // the address changed meanwhile
  };
  const useGooglePhoto = () => {
    newPhotos.photo = googleOffer;
    values.photo = initial.photo;
    $('[data-google-photo]', el).hidden = true;
    drawPhoto('photo');
    inputs.photo.focus({ focusVisible: false }); // the button is gone
  };
  /** The one just added and the saved one alike. */
  const removePhoto = (field) => {
    delete newPhotos[field];
    values[field] = '';
    drawPhoto(field);
    if (field === 'photo') offerGoogle();
    inputs[field].focus({ focusVisible: false }); // the button is gone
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
    typedDate = DATE_FIELDS.includes(name) ? name : '';
    if (name === 'deceased') drawDeath();
    if (NAME_FIELDS.includes(name)) drawName();
    drawShare();
    onChange(fieldOf(name));
  };
  el.onchange = ({ target }) => {
    if (target.name === 'account') offerGoogle();
    if (target.type === 'file') busy(null, () => setPhoto(target.name, target));
    if ('sameGrave' in target.dataset && target.value) copyGrave(target.value);
    if (DATE_FIELDS.includes(target.name)) tidyDate(target);
    endTyping();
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
      onPick: (text) => {
        typedDate = '';
        fill(name, text);
      },
    });
    inputs[name].addEventListener('blur', endTyping); // also when the date is back as it was, which is no change
  }

  drawFace();
  drawGravePhoto();
  drawDeath();
  drawGravePin();
  drawShare();
  $('[data-google-photo]', el)?.addEventListener('click', useGooglePhoto);
  offerGoogle();
  return {
    drawFace,
    drawDates,
    drawGravePhoto,
    drawGravePin,
    drawDeath,
    drawShare,
    setGravePin,
    removePhoto,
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
