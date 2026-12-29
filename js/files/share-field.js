// The field for new people in the sharing window. It takes addresses or the name of a file, which stands for everyone with access to it or an address on a card in it.
import { fold, matcher } from '../lib/text.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { connectHints, hintList } from '../ui/suggestions.js';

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

const hintContent = ({ id, name, count, email }) =>
  id
    ? html`${icon('table')}<span>${name}<small>${tr`people to add: ${count}`}</small></span>`
    : html`<span>${email}${name && html`<small>${name}</small>`}</span>`;

/** `sources`: gives what shareHints needs. `onPick` gets the chosen hint. */
export function connectShareField(root, { sources, onPick }) {
  const { input, show } = connectHints(root, {
    find: (typed) => shareHints(sources(), typed),
    contentOf: hintContent,
    onPick: (hint) => {
      input.value = '';
      onPick(hint);
    },
  });
  input.addEventListener('click', show);
}
