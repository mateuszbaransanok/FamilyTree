// The top of the sharing window: an address and the access it gets on Enter. While typing, the address filters the list of people.
import { isEmail } from '../lib/text.js';
import { tr } from '../i18n/i18n.js';
import { $, $$, html } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { accessRows } from './access-list.js';
import { emailsIn } from './invites.js';

/** `entries`: [{ file, role }], what is chosen at the start. */
export const shareField = (entries) =>
  html`<div data-share-field>
    <label
      >E-mail address<input
        autocomplete="off"
        autocapitalize="off"
        inputmode="email"
        enterkeyhint="send"
        placeholder="find or add a person"
    /></label>
    <section class="access" data-given>
      <h3>
        Access to give
        <help-tip
          >Type an address and press Enter to share the files this way at once. Someone who can already do
          more keeps it.</help-tip
        >
      </h3>
      <ul class="list">
        ${accessRows('', entries)}
      </ul>
    </section>
  </div>`;

const chosenIn = (row) => $('input:checked', row)?.value;

/** Keeps the row of all the files and the rows of single ones in step. */
function connectRows(root) {
  const all = $('[data-file=""]', root);
  const single = $$('[data-file]', root).filter((row) => row !== all);
  const choose = (row, role) =>
    $$('input', row).forEach((input) => {
      input.checked = input.value === role;
    });
  if (all)
    root.onchange = ({ target }) => {
      if (all.contains(target)) single.forEach((row) => choose(row, target.value));
      else choose(all, single.every((row) => chosenIn(row) === target.value) ? target.value : null);
    };
  return () => new Map(single.map((row) => [row.dataset.file, chosenIn(row)]));
}

/** `onType` gets the text, `onShare` the addresses and a map from the id of a file to the chosen role, `openFirst` opens the first person who fits a part of an address and says whether there is one. */
export function connectShareField(root, { onType, onShare, openFirst }) {
  const input = $('input', root);
  const rolesOf = connectRows($('[data-given]', root));
  const clear = () => {
    input.value = '';
    input.blur(); // on a phone the keyboard would cover the list
  };
  input.addEventListener('input', () => onType(input.value));
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    const emails = emailsIn(input.value);
    if (!emails.length) return;
    // Sending cannot be undone, so an address is never guessed from its part.
    if (emails.every(isEmail)) {
      clear();
      onShare(emails, rolesOf());
    } else if (openFirst()) clear();
    else toast(tr`Type the whole e-mail address.`, 'bad');
  });
}
