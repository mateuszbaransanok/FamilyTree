// The files on the card: where the person is, and what to do when the site took one person for two or two for one.
import { samePerson } from '../data/match.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { copiesOf, fileNames } from './conflicts.js';
import { isLeaving } from './draft.js';

/** With one file there is nothing to say. */
export const filesLine = (data, p) =>
  data.files.length > 1 &&
  html`<p>${p.sources.length > 1 ? tr`In files` : tr`In file`}: <b>${fileNames(data, p.sources)}</b></p>`;

// ---- One person or two ----
/** Why entries from different files are shown as one person. */
function reasonFor(data, p) {
  const [{ file, copy }, ...others] = copiesOf(data, p);
  const email = data.emailIn(p.id, file);
  if (email && others.every((other) => email === data.emailIn(p.id, other.file)))
    return tr`One person, because the files have the same e-mail address.`;
  if (others.every((other) => samePerson(copy, other.copy)))
    return tr`One person, because the files have the same name and the same year of birth or death.`;
  return tr`One person, because the files have the same relatives.`;
}

const howRecognised = html`<div class="hint">
  <b>How do we know it is the same person?</b>
  <p>It joins entries from different files when they have:</p>
  <ul class="plain">
    <li>the same e-mail address, or</li>
    <li>
      the same first name (the second one may be missing), birth surname, and at least the year of birth or
      death, or
    </li>
    <li>the same child as its biological mother or father, or</li>
    <li>the same first name and the same partner, parent or child.</li>
  </ul>
</div>`;

/** Where the person is saved and how their entries are joined. Rarely needed, so it is folded. */
export function filesSection({ data }, draft) {
  const hasManyFiles = data.files.length > 1;
  const canLink = data.people.length > 1;
  if (draft.link || (!hasManyFiles && !canLink)) return '';
  const p = draft.base;
  return html`<details class="entries">
    <summary>${hasManyFiles ? tr`Files and links` : tr`Linking entries`}</summary>
    ${filesLine(data, p)}
    ${
      p.sources.length > 1 &&
      html`<p class="hint">
        ${reasonFor(data, p)} If these are two people, correct the data of one of them in the sheet.
      </p>`
    }
    ${hasManyFiles && howRecognised}
    ${
      canLink &&
      html`<div class="twice">
        <b>When the same person is in the tree twice</b>
        <button type="button" class="btn primary" data-link>
          ${icon('link')}<span>Link to another entry of this person</span>
        </button>
      </div>`
    }
  </details>`;
}

/** The end of the card: removing the person from every file at once. */
export function removalSection(data, draft) {
  if (draft.link) return '';
  if (!isLeaving(draft))
    return html`<button type="button" class="btn danger" data-remove-everywhere>
      ${icon('trash')}<span>Remove person</span>
    </button>`;
  const staysIn = draft.base.sources.filter((i) => !data.files[i].canEdit);
  return html`<p class="hint">
      ${
        staysIn.length
          ? tr`After saving, this person will stay only in the files you cannot change: ${fileNames(data, staysIn)}.`
          : tr`After saving, this person will disappear from the tree together with their relations.`
      }
    </p>
    <button type="button" class="btn" data-restore-everywhere>
      ${icon('undo')}<span>Restore the person</span>
    </button>`;
}
