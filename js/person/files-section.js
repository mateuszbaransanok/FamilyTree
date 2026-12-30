// The files on the card: where the person is, and what to do when the site took one person for two or two for one.
import { samePerson } from '../data/match.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { copiesOf, fileNames } from './conflicts.js';
import { isLeaving, ownFiles } from './draft.js';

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
  return tr`One person, because the files have a relative in common, and the names and dates do not differ.`;
}

const howRecognised = html`<div class="hint">
  <b>When is it the same person?</b>
  <p>The site joins entries from different files when one of these agrees:</p>
  <ul class="plain">
    <li>the e-mail address,</li>
    <li>the first name, surname and the year of birth or death,</li>
    <li>
      one relative (a parent, partner or child), when the first name, surname, dates of birth and death and
      sex are the same or missing.
    </li>
  </ul>
  <p>
    The birth surname counts, or the current one when it is missing in one of the files. A different sex or
    another date means two people, unless the e-mail address is the same.
  </p>
</div>`;

/** Where the person is saved and how their entries are joined. At the end of the card, so in sight, not folded. */
export function filesSection({ data }, draft) {
  const hasManyFiles = data.files.length > 1;
  const canLink = data.people.length > 1;
  if (draft.link || (!hasManyFiles && !canLink)) return '';
  const p = draft.base;
  return html`<h3>${hasManyFiles ? tr`Files and links` : tr`Linking entries`}</h3>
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
    }`;
}

/** The end of the card: removing the person from every file at once. */
export function removalSection(data, draft) {
  if (draft.link) return '';
  const { sources } = draft.base;
  const own = ownFiles(data, draft.base);
  const from = fileNames(
    data,
    sources.filter((i) => own.includes(data.files[i].id)),
  );
  if (!isLeaving(draft))
    return html`${own.length > 1 && html`<p class="hint">${tr`Removes this person from all these files: ${from}.`}</p>`}
      <button type="button" class="btn danger" data-remove-everywhere>
        ${icon('trash')}<span>Remove person</span>
      </button>`;
  const staysIn = sources.filter((i) => !data.files[i].canEdit);
  return html`<p class="hint">
      ${data.files.length > 1 && tr`Will be removed from: ${from}.`}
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
