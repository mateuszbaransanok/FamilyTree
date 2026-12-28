// The field for new people in the sharing window. It takes addresses or the name of a file, which stands for everyone with access to it.
import { fold, matcher } from '../lib/text.js';
import { tr } from '../i18n/i18n.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { connectList, hintList, showList } from '../ui/suggestions.js';

const MAX_HINTS = 6;

export const shareField = html`<div class="hinted" data-share-field>
  <input
    id="share-email"
    name="email"
    autocomplete="off"
    autocapitalize="off"
    inputmode="email"
    enterkeyhint="enter"
    placeholder="e-mail address or file name"
  />${hintList}
</div>`;

/** The file someone typed: its whole name, or a part with a space in it, which no address has, when only one file fits. */
export function fileNamed(files, typed) {
  const exact = files.filter(({ name }) => fold(name) === fold(typed));
  if (exact.length || typed.includes('@') || !/\S\s+\S/.test(typed)) return exact[0];
  const fitting = files.filter(({ name }) => matcher(typed)(name));
  return fitting.length === 1 ? fitting[0] : undefined;
}

/** `files`: [{ id, name, count }], `contacts`: [{ email, name }]. Files go first. With nothing typed yet, only files. */
export function shareHints({ files, contacts }, typed) {
  const fits = matcher(typed);
  const people = fold(typed) ? contacts.filter(({ email, name }) => fits(`${email} ${name}`)) : [];
  return [...files.filter(({ name }) => fits(name)), ...people].slice(0, MAX_HINTS);
}

const hintRow = ({ id, name, count, email }, i) =>
  html`<li>
    <button type="button" class="chip" data-hint="${i}">
      ${
        id
          ? html`${icon('table')}<span
                >${name}<small>${tr`people with access, to add: ${count}`}</small></span
              >`
          : html`<span>${email}${name && html`<small>${name}</small>`}</span>`
      }
    </button>
  </li>`;

/** `sources`: gives what shareHints needs. `onPick` gets the chosen hint. */
export function connectShareField(root, { sources, onPick }) {
  const input = $('input', root);
  const list = $('[data-hints]', root);
  let hints = [];
  const hide = connectList(root, input, list);
  const show = () => {
    hints = shareHints(sources(), input.value);
    put(list, hints.map(hintRow));
    if (hints.length) showList(list);
    else hide();
  };
  input.addEventListener('input', show);
  input.addEventListener('click', show);
  onButtons(list, {
    hint: (i) => {
      input.value = '';
      input.focus(); // before hiding, because the focus may be in the list
      hide();
      onPick(hints[i]);
    },
  });
}
