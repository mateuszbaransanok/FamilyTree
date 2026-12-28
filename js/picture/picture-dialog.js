// The picture of the tree: a preview, and buttons to send, save or print it.
import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, html } from '../ui/dom.js';
import { busy } from '../ui/feedback.js';
import { toJpeg } from '../ui/images.js';
import { drawPicture } from './draw-picture.js';

const QUALITY = 0.92;

function save(url, name) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
}

/** Closing the menu of the device without choosing anything is not an error. */
const send = (file) =>
  navigator.share({ files: [file] }).catch((error) => {
    if (error.name !== 'AbortError') throw error;
  });

export async function pictureDialog(tree) {
  const canvas = await drawPicture(tree);
  const isWide = canvas.width > canvas.height;
  const blob = await toJpeg(canvas, QUALITY);
  canvas.width = canvas.height = 0; // phones have little memory for pictures
  if (!blob) throw new Error(tr`The picture could not be made. Collapse some branches and try again.`);
  const file = new File([blob], `${tr`family-tree`}.jpg`, { type: blob.type });
  const url = URL.createObjectURL(blob);
  const canSend = !!navigator.canShare?.({ files: [file] });

  const el = dialog(
    html`<h2>Save a picture</h2>
      <p class="muted">
        Everyone who is in the chart now. To change that, collapse branches or choose others.
      </p>
      <img class="picture" src="${url}" alt="Picture of the tree" />
      <div class="actions">
        <button type="button" class="btn" data-close>Close</button>
        <button type="button" class="btn" data-print>Print</button>
        ${canSend && html`<button type="button" class="btn" data-send>Send</button>`}
        <button type="button" class="btn primary" data-save>Save</button>
      </div>`,
    { className: 'wide' },
  );
  // Printed instead of the page, see css/print.css.
  const sheet = new Image();
  sheet.className = 'print-sheet';
  sheet.classList.toggle('across', isWide);
  sheet.alt = '';
  sheet.src = url;
  document.body.append(sheet);

  $('[data-print]', el).onclick = ({ currentTarget }) =>
    busy(currentTarget, async () => {
      await sheet.decode();
      print();
    });
  $('[data-save]', el).onclick = () => save(url, file.name);
  if (canSend) $('[data-send]', el).onclick = ({ currentTarget }) => busy(currentTarget, () => send(file));
  el.addEventListener('close', () => {
    sheet.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000); // saving may still be reading it
  });
}
