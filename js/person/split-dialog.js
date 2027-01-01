// Separating a person: which entry gets other data, and what happens when it would still be the same person.
import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { answerOf, confirmDialog, dialog } from '../ui/dialog.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { familyLine, personRow } from './entry.js';

/** The entry as written in its file, with the relatives of the person. */
const choice =
  (ix, p) =>
  ({ copy, number, name }, index) =>
    html`<li>
      <button type="button" class="chip" data-entry="${index}" title="Change this entry">
        ${personRow(
          copy,
          fullName(copy),
          lifespan(copy),
          familyLine(ix, { ...copy, id: p.id }),
          number === undefined ? name : tr`${name} · ID: ${number}`,
        )}${icon('edit')}
      </button>
    </li>`;

/** `choices`: from splitChoices. Resolves to { file, row, number, name } of the one chosen, or null. */
export const chooseEntry = ({ ix }, p, choices) =>
  answerOf(
    dialog(
      html`<h2>Separate: ${fullName(p)}</h2>
        <p class="muted">
          Choose the entry whose data you will change. Only that entry gets the changes, and it is separated
          when its data no longer match.
        </p>
        <ul class="alike-list">
          ${choices.map(choice(ix, p))}
        </ul>`,
    ),
    {
      entry: (button) => {
        const { file, row, number, name } = choices[button.dataset.entry];
        return { file, row, number, name };
      },
    },
  );

/** `reason`: why they are still one person. Returns true to give up separating. */
export const confirmTogether = (reason) =>
  confirmDialog(
    tr`These people will not be separated`,
    html`<p>${reason}</p>
      <p>
        Change what joins them, for example the year of birth. Otherwise they stay one person, and what you
        entered while separating will be lost.
      </p>`,
    tr`Do not separate`,
    { back: tr`Back to editing`, kind: 'primary' },
  );
