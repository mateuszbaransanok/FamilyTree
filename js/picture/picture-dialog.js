// The picture of the family, to save, send or print: whom it shows, in which view, whose relatives they are and in what format.
import { relations } from '../family/kin.js';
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
import { ALL } from '../tree/generations.js';
import { VIEWS } from '../tree/views.js';
import { crossfade } from '../ui/crossfade.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, put, redraw } from '../ui/dom.js';
import { busy, showFailure } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';
import { toJpeg } from '../ui/images.js';
import { drawPicture } from './draw-picture.js';
import { CHART, FORMATS, GROUPS, TURNS, canTurn, ratioOf } from './formats.js';

const QUALITY = 0.92;

function save({ url, file }) {
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
}

/** Closing the menu of the device without choosing anything is not an error. */
const send = ({ file }) =>
  navigator.share({ files: [file] }).catch((error) => {
    if (error.name !== 'AbortError') throw error;
  });

const canSend = () =>
  !!navigator.canShare?.({ files: [new File([''], 'picture.jpg', { type: 'image/jpeg' })] });

async function makePicture(content, ratio) {
  const canvas = await drawPicture(content, ratio);
  const isWide = canvas.width > canvas.height;
  const blob = await toJpeg(canvas, QUALITY);
  canvas.width = canvas.height = 0; // phones have little memory for pictures
  if (!blob) throw new Error(tr`The picture could not be made. Choose fewer people and try again.`);
  const file = new File([blob], `${tr`family-tree`}.jpg`, { type: blob.type });
  return { isWide, file, url: URL.createObjectURL(blob) };
}

const forget = (picture) => picture && setTimeout(() => URL.revokeObjectURL(picture.url), 60_000); // saving may still be reading it

// ---- Options ----
const formatField = ({ format, turn }) =>
  html`<span>Format</span>
    <div class="format">
      <select aria-label="Format">
        ${selectOptions([[CHART, tr`Like the chart`]], format)}
        ${Object.entries(GROUPS).map(
          ([group, title]) =>
            html`<optgroup label="${title}">
              ${selectOptions(
                Object.entries(FORMATS)
                  .filter(([, choice]) => choice.group === group)
                  .map(([key, { name }]) => [key, name]),
                format,
              )}
            </optgroup>`,
        )}
      </select>
      ${
        canTurn(format) &&
        html`<div class="seg" role="group" aria-label="Format">
          ${Object.entries(TURNS).map(
            ([key, { name, about }]) =>
              html`<button
                type="button"
                data-turn="${key}"
                aria-pressed="${String(key === turn)}"
                title="${about}"
              >
                ${name}
              </button>`,
          )}
        </div>`
      }
    </div>`;

/**
 * `tree`: the view of the page, whose people, view and open card the window starts with. The filter is one for both, and the rest is only about the
 * picture. `state`: what the window had before.
 */
export function pictureDialog(tree, { filter, onFilter, state }) {
  const { ix } = tree;
  const start = { view: tree.mode, format: CHART, turn: 'across', kin: tree.selected, ...state };
  const choice = startingChoice(ix, filter, start);
  if (!ix.byId.has(choice.kin)) choice.kin = null;
  const el = dialog(
    html`<h2>Picture</h2>
      ${narrowingFields(
        html`<div class="option extra"></div>
          <div class="kin">${peopleField(tr`Relationships to a person`, tr`Choose a person`)}</div>
          <div class="option shape"></div>`,
      )}
      <div class="picture"><img alt="Picture of the family" /></div>
      <p class="hint" data-folded hidden>
        Generations collapsed in the chart are not in the picture. Expand them there to have everyone.
      </p>
      <div class="actions">
        <button type="button" class="btn" data-print>Print</button>
        ${canSend() && html`<button type="button" class="btn" data-send>Send</button>`}
        <button type="button" class="btn primary" data-save>Save</button>
      </div>`,
    {
      className: 'page',
      name: 'picture',
      stateOf: () => ({ view: choice.view, format: choice.format, turn: choice.turn, kin: choice.kin }),
    },
  );
  const [preview, actions] = [$('.picture', el), $('.actions', el)];
  const sheet = new Image(); // printed instead of the page, see css/print.css
  sheet.alt = '';
  document.body.append(sheet);
  let picture = null;
  const hasCaptions = () => choice.view !== 'timeline';

  const show = async (next) => {
    forget(picture);
    picture = next;
    sheet.src = next.url;
    await sheet.decode(); // so that the preview is never empty for a moment
    await crossfade(() => {
      $('img', preview).src = next.url;
      preview.ariaBusy = false;
      return $('img', preview).decode();
    });
    sheet.className = `print-sheet ${next.isWide ? 'across' : 'upright'}`;
  };

  // ---- Drawing: one picture at a time, and only the last of those asked for ----
  let round = 0;
  let last = Promise.resolve();
  const draw = () => {
    round += 1;
    const mine = round;
    const isCurrent = () => el.isConnected && mine === round;
    preview.ariaBusy = true;
    actions.inert = true;
    $('[data-folded]', el).hidden = tree.range.from === ALL.from && tree.range.to === ALL.to;
    last = last.then(async () => {
      if (!isCurrent()) return;
      try {
        const from = hasCaptions() ? choice.kin : null;
        const content = {
          ix,
          selected: from,
          captions: relations(ix, from),
          layoutWith: (stretch) => tree.layoutWith({ mode: choice.view, stretch }),
        };
        const next = await makePicture(content, ratioOf(choice.format, choice.turn));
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

  // ---- Whose relatives they are ----
  const kin = $('.kin', el);
  const drawKin = () => {
    const p = choice.kin && ix.byId.get(choice.kin);
    kin.inert = !hasCaptions();
    kin.title = hasCaptions() ? '' : tr`There are no captions on the timeline`;
    put($('.chosen-people', kin), p && personPill(p, 'forget'));
    $('input', kin).placeholder = p ? tr`Choose someone else` : tr`Choose a person`;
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
  const drawShape = () => redraw(shape, formatField(choice));
  shape.addEventListener('change', ({ target }) => {
    choice.format = target.value;
    choice.turn = FORMATS[choice.format]?.turn ?? choice.turn;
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
    },
  });

  onButtons(actions, {
    print: (_, button) =>
      busy(button, async () => {
        await sheet.decode();
        print();
      }),
    send: (_, button) => busy(button, () => send(picture)),
    save: () => save(picture),
  });
  el.addEventListener('close', () => {
    sheet.remove();
    forget(picture);
  });
}
