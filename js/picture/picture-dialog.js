// The picture of the family, to save or send: whom it shows, in which view, whose relatives they are and in what format.
import { captionsFor } from '../family/kin.js';
import { tr } from '../i18n/i18n.js';
import {
  connectNarrowing,
  narrowingFields,
  peopleField,
  personPill,
  segments,
  startingChoice,
} from '../person/narrowing.js';
import { connectSearch } from '../person/search.js';
import { VIEWS } from '../tree/views.js';
import { crossfade } from '../ui/crossfade.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, put, redraw } from '../ui/dom.js';
import { busy, showFailure, showMessage, toast } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';
import { toJpeg } from '../ui/images.js';
import { SIZES } from '../tree/look.js';
import { EFFECTS, EXTENTS, FILLS, USUAL_CARDS, hasBackground } from './card-styles.js';
import { followZooming, zoomButtons } from './zooming.js';
import { chartRatioOf, drawPicture } from './draw-picture.js';
import { CHART, FORMATS, QUALITIES, TURNS, USUAL_QUALITY, hasTurn, ratioOf, turnOf } from './formats.js';

const JPEG_QUALITY = 0.92;

function download({ url, file }) {
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
}

/** Closing the menu of the device without choosing anything is not an error. */
const share = ({ file }) =>
  navigator.share({ files: [file] }).catch((error) => {
    // The browser opens the menu only soon after a click, and a large picture takes longer. The second time it is ready.
    if (error.name === 'NotAllowedError') toast(tr`The picture is ready. Press “Save” again.`, 'note');
    else if (error.name !== 'AbortError') throw error;
  });

/** The menu of a phone saves the picture among the photos, which a page cannot do, and also sends it. A computer saves the file at once. */
const hasMenu = () =>
  matchMedia('(pointer: coarse)').matches &&
  !!navigator.canShare?.({ files: [new File([''], 'picture.jpg', { type: 'image/jpeg' })] });

const save = (picture) => (hasMenu() ? share(picture) : download(picture));

async function makePicture(content, options) {
  const { canvas, photoSide } = await drawPicture(content, options);
  const canvasRatio = canvas.width / canvas.height;
  const blob = await toJpeg(canvas, JPEG_QUALITY);
  canvas.width = canvas.height = 0; // phones have little memory for pictures
  if (!blob) throw new Error(tr`The picture could not be made. Choose fewer people and try again.`);
  const file = new File([blob], `${tr`family-tree`}.jpg`, { type: blob.type });
  return { ratio: canvasRatio, photoSide, file, url: URL.createObjectURL(blob) };
}

const forget = (picture) => picture && setTimeout(() => URL.revokeObjectURL(picture.url), 60_000); // saving may still be reading it

/** Lets the page show that it is working before the drawing stops it for a while. A page in the background has no frames, so it does not wait long. */
const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, 200);
  });

// ---- Options ----
const formatField = ({ format, turn }) =>
  html`<span>Proportions</span>
    <div class="format">
      <drop-list aria-label="Proportions">
        ${selectOptions([[CHART, tr`Automatic`]], format)}
        ${Object.entries(FORMATS).map(
          ([key, { note }]) =>
            html`<option value="${key}" data-note="${note}" ${key === format && html`selected`}>
              ${key}
            </option>`,
        )}
      </drop-list>
      ${
        hasTurn(format) &&
        html`<div class="seg" role="group" aria-label="Proportions">
          ${Object.entries(TURNS).map(
            ([key, { name, about }]) =>
              html`<button
                type="button"
                data-turn="${key}"
                aria-pressed="${String(key === turn)}"
                title="${format === CHART ? tr`Follows the shape of the chart` : about}"
                ${format === CHART && html`disabled`}
              >
                ${name}
              </button>`,
          )}
        </div>`
      }
    </div>`;

const qualityField = (quality) =>
  html`<div class="quality" title="How large the photos of people are in the picture">
    <span>Quality</span>
    <drop-list aria-label="Quality">
      ${Object.entries(QUALITIES).map(
        ([key, { name, photoSide }]) =>
          html`<option value="${key}" data-note="${photoSide} px" ${key === quality && html`selected`}>
            ${name}
          </option>`,
      )}
    </drop-list>
  </div>`;

/** The background of the cards. */
const CARD_FIELDS = {
  fill: { title: tr`Background of the cards`, options: FILLS },
  effect: { title: tr`Effect of the background`, options: EFFECTS },
  extent: { title: tr`Size of the background`, options: EXTENTS },
};

/** Without a background there is nothing more to choose about it. */
function drawCardField(el, choice, { name, title, options }) {
  const field = $(`.card-${name}`, el);
  field.inert = name !== 'fill' && !hasBackground(choice);
  field.title = field.inert ? tr`The cards have no background` : '';
  put(field, segments(name, title, Object.entries(options), choice[name]));
}

const percent = (size) => Math.round(size * 100);
const sizeField = (size) =>
  html`<label class="option size" title="Smaller cards have more room around, larger ones are easier to read">
    <span>Size of the cards <output>${percent(size)}%</output></span>
    <div class="slider">
      <input
        type="range"
        min="${percent(SIZES[0])}"
        max="${percent(SIZES[1])}"
        step="5"
        value="${percent(size)}"
      />
    </div>
  </label>`;

/**
 * `tree`: the view of the page, whose people and view the window starts with. The filter is one for both, and the rest is only about the
 * picture. `state`: what the window had before.
 */
export function pictureDialog(tree, { filter, onFilter, state }) {
  const { ix } = tree;
  const start = {
    view: tree.mode,
    format: CHART,
    turn: null,
    size: 1,
    quality: USUAL_QUALITY,
    ...USUAL_CARDS,
    kin: null, // chosen only here: the open card is not about the picture
    ...state,
  };
  const choice = startingChoice(ix, filter, start);
  if (!ix.byId.has(choice.kin)) choice.kin = null;
  if (!FORMATS[choice.format]) choice.format = CHART; // the window may remember one that is no longer there
  if (!QUALITIES[choice.quality]) choice.quality = USUAL_QUALITY;
  const el = dialog(
    html`<h2>Picture</h2>
      ${narrowingFields(
        html`<div class="option extra"></div>
          <div class="kin">${peopleField(tr`Relationships to a person`, tr`Choose a person`)}</div>
          <div class="option shape"></div>
          <div class="cards">
            ${sizeField(choice.size)}
            ${Object.keys(CARD_FIELDS).map((name) => html`<div class="option card-${name}"></div>`)}
          </div>`,
      )}
      <div class="picture">
        <div class="surface" tabindex="0" aria-label="Preview. Arrow keys move it, plus and minus zoom.">
          <img alt="Picture of the family" draggable="false" />
        </div>
        ${zoomButtons()}
      </div>
      <div class="actions">
        ${qualityField(choice.quality)}
        <button type="button" class="btn primary" data-save>Save</button>
      </div>`,
    {
      className: 'page',
      name: 'picture',
      stateOf: () => {
        const { view, format, turn: chosenTurn, size, quality, fill, effect, extent, kin: person } = choice;
        return { view, format, turn: chosenTurn, size, quality, fill, effect, extent, kin: person };
      },
    },
  );
  const [preview, actions] = [$('.picture', el), $('.actions', el)];
  let picture = null;
  const hasCaptions = () => choice.view !== 'timeline';
  const layoutWith = (stretch, isSketch, height) =>
    tree.layoutWith({ mode: choice.view, size: choice.size, stretch, isSketch, height });
  const closed = new AbortController();
  const showWhole = followZooming($('.surface', el), $('.picture .toolbar', el), closed.signal);
  let turn = null; // the one in use, also when nobody has chosen any

  const show = async (next) => {
    const isSameShape = picture && Math.abs(picture.ratio / next.ratio - 1) < 0.02;
    forget(picture);
    picture = next;
    const image = new Image();
    image.src = next.url;
    await image.decode(); // so that the preview is never empty for a moment
    await crossfade(() => {
      $('img', preview).src = next.url;
      preview.ariaBusy = false;
      if (!isSameShape) showWhole();
      return $('img', preview).decode();
    });
  };

  // ---- Drawing: one picture at a time, and only the last of those asked for ----
  let round = 0;
  let last = Promise.resolve();
  let made = null; // the picture to save, when the preview is too small for that
  const wantedSide = () => QUALITIES[choice.quality].photoSide;
  /** The preview shows a low quality as it is, but not a high one, because that takes much time and memory. */
  const previewSide = () => Math.min(wantedSide(), QUALITIES[USUAL_QUALITY].photoSide);
  const contentNow = () => {
    const selected = hasCaptions() ? choice.kin : null;
    return { ix, selected, captions: captionsFor(ix, selected), layoutWith, cards: choice };
  };
  const draw = () => {
    round += 1;
    forgetMade();
    const mine = round;
    const isCurrent = () => el.isConnected && mine === round;
    preview.ariaBusy = true;
    actions.inert = true;
    last = last.then(async () => {
      if (!isCurrent()) return;
      try {
        const size = { ratio: ratioOf(choice.format, turn), photoSide: previewSide(), use: 'preview' };
        const next = await makePicture(contentNow(), size);
        if (isCurrent()) await show(next);
        else forget(next);
      } catch (error) {
        if (isCurrent()) showFailure(error);
      }
      if (!isCurrent()) return;
      preview.ariaBusy = false;
      actions.inert = !picture;
    });
  };

  // ---- The picture to save: the preview, or one drawn for this, when the photos should be larger ----
  const makeLarger = async (photoSide) => {
    const done = showMessage(tr`Preparing the picture…`, 'working');
    try {
      await nextFrame();
      const size = { ratio: ratioOf(choice.format, turn), photoSide, use: 'saved' };
      const larger = await makePicture(contentNow(), size);
      if (larger.photoSide < photoSide)
        toast(
          tr`The picture is too large for this device, so the photos on it are ${larger.photoSide} px wide instead of ${photoSide}. With fewer people they will be sharper.`,
          'note',
        );
      return larger;
    } finally {
      done();
    }
  };
  /** Kept until something changes, so that saving the same picture again does not draw it again. */
  const pictureToSave = () => {
    if (picture.photoSide === wantedSide()) return picture;
    if (!made) {
      const making = makeLarger(wantedSide());
      made = making;
      // The next preview waits, because two pictures at once could be too much.
      last = making.then(
        () => {},
        () => {
          if (made === making) made = null;
        },
      );
    }
    return made;
  };
  const forgetMade = () => {
    made?.then(forget, () => {}); // the button that asked for it shows the error
    made = null;
  };
  $('.quality', actions).addEventListener('change', ({ target }) => {
    const before = previewSide();
    choice.quality = target.value;
    if (previewSide() === before) forgetMade();
    else draw();
  });

  // ---- Whose relatives they are ----
  const kin = $('.kin', el);
  const drawKin = () => {
    const p = choice.kin && ix.byId.get(choice.kin);
    kin.inert = !hasCaptions();
    kin.title = hasCaptions() ? '' : tr`There are no captions on the timeline`;
    put($('.chosen-people', kin), p && personPill(p, 'forget'));
    $('input', kin).hidden = !!p; // only one person, so there is nothing more to type
  };
  const setKin = (id) => {
    choice.kin = id;
    drawKin();
    draw();
  };
  connectSearch($('.find', kin), { ix: () => ix, people: () => [...ix.byId.values()], onPick: setKin });
  onButtons(kin, {
    forget: () => {
      setKin(null);
      $('h2', el).focus();
    },
  });

  // ---- Format ----
  const shape = $('.shape', el);
  const drawShape = () => {
    turn = turnOf(choice, chartRatioOf(layoutWith(null, true)));
    redraw(shape, formatField({ format: choice.format, turn }));
  };
  shape.addEventListener('change', ({ target }) => {
    choice.format = target.value;
    if (FORMATS[choice.format]?.turn) choice.turn = null; // a phone stands, whatever the paper did
    drawShape();
    draw();
  });

  // ---- Size of the cards: the picture is drawn after the slider is let go, because that takes a while ----
  const sizes = $('.size', el);
  const drawSize = () => {
    const { value, min, max } = $('input', sizes);
    $('output', sizes).textContent = `${value}%`;
    $('.slider', sizes).style.setProperty('--to', (value - min) / (max - min));
  };
  drawSize();
  sizes.addEventListener('input', drawSize);
  sizes.addEventListener('change', ({ target }) => {
    choice.size = target.value / 100;
    drawShape();
    draw();
  });

  connectNarrowing($('.choice', el), ix, choice, {
    onFilter,
    onChange: draw,
    options: {
      view: () => {
        put($('.extra', el), segments('view', tr`View`, Object.entries(VIEWS), choice.view));
        drawKin();
      },
      turn: drawShape,
      ...Object.fromEntries(
        Object.entries(CARD_FIELDS).map(([name, { title, options }]) => [
          name,
          () => drawCardField(el, choice, { name, title, options }),
        ]),
      ),
    },
  });

  onButtons(actions, {
    save: (_, button) => busy(button, async () => save(await pictureToSave())),
  });
  el.addEventListener('close', () => {
    closed.abort();
    forget(picture);
    forgetMade();
  });
}
