// The field for an address in the sharing window, with addresses from the cards to choose from.
import { fold, matcher } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { connectHints, hintList } from '../ui/suggestions.js';

const MAX_HINTS = 6;

export const shareField = html`<div class="hinted" data-share-field>
  <input
    id="share-email"
    name="email"
    type="email"
    autocomplete="off"
    autocapitalize="off"
    inputmode="email"
    enterkeyhint="enter"
    placeholder="e-mail address"
  />${hintList}
</div>`;

/** `contacts`: [{ email, name }]. Only once something is typed. */
export function shareHints(contacts, typed) {
  const fits = matcher(typed);
  return fold(typed)
    ? contacts.filter(({ email, name }) => fits(`${email} ${name}`)).slice(0, MAX_HINTS)
    : [];
}

const hintContent = ({ name, email }) => html`<span>${email}${name && html`<small>${name}</small>`}</span>`;

/** `contacts`: gives what shareHints needs. `onPick` gets the chosen address. */
export function connectShareField(root, { contacts, onPick }) {
  connectHints(root, {
    find: (typed) => shareHints(contacts(), typed),
    contentOf: hintContent,
    onPick: (hint) => {
      root.querySelector('input').value = '';
      onPick(hint);
    },
  });
}
