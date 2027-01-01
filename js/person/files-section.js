// The files on the card: where the person is, and what to do when the site took one person for two or two for one.
import { samePerson } from '../data/match.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { copiesOf, fileNames } from './conflicts.js';
import { isLeaving, ownFiles } from './draft.js';
import { canSplit } from './link.js';

/** With one file there is nothing to say. */
export const filesLine = (data, p) =>
  data.files.length > 1 &&
  html`<p>${p.sources.length > 1 ? tr`In files` : tr`In file`}: <b>${fileNames(data, p.sources)}</b></p>`;

// ---- One person or two ----
/** Why entries from different files are shown as one person. */
export function reasonFor(data, p) {
  const [{ file, copy }, ...others] = copiesOf(data, p);
  const email = data.emailIn(p.id, file, copy.id);
  if (email && others.every((other) => email === data.emailIn(p.id, other.file, other.copy.id)))
    return tr`One person, because the e-mail address is the same.`;
  if (others.every((other) => samePerson(copy, other.copy)))
    return tr`One person, because the first name, surname and date are the same.`;
  return tr`One person, because they have a relative in common, and the first name, surname and date do not differ.`;
}

const howRecognised = html`<div class="hint">
  <b>When is it the same person?</b>
  <p>One of these is enough:</p>
  <ul class="bullets">
    <li>the same e-mail address,</li>
    <li>the same first name, surname and date of birth (or of death, when there is no date of birth),</li>
    <li>one relative in common, when these data are the same, even if a date is missing in both entries.</li>
  </ul>
  <p>The birth surname counts, or the current one when it is missing.</p>
</div>`;

/** Where the person is saved and why the entries are one person. At the end of the card, so in sight, not folded. */
export function filesSection({ data }, { base: p, link, split }, { isLocked = false } = {}) {
  if (split) return '';
  const copies = copiesOf(data, p);
  const crowded = p.sources.filter((i) => copies.filter(({ file }) => file === i).length > 1);
  const linkButton =
    !link &&
    !isLocked &&
    data.people.length > 1 &&
    html`<button type="button" class="btn" data-link-other>
      ${icon('link')}<span>Link with another person</span>
    </button>`;
  if (link || (data.files.length < 2 && !crowded.length)) return linkButton;
  return html`<h3>Files</h3>
    ${filesLine(data, p)}
    ${
      crowded.length > 0 &&
      html`<p class="hint">
        ${tr`This person is entered more than once in: ${fileNames(data, crowded)}. The extra entries will go once nothing differs in them and you save a change of this card.`}
      </p>`
    }
    ${copies.length > 1 && html`<p class="hint">${reasonFor(data, p)}</p>`} ${howRecognised}
    <div class="stack">
      ${
        !isLocked &&
        canSplit(data, p) &&
        html`<button type="button" class="btn" data-split>
          ${icon('unlink')}<span>Separate people</span>
        </button>`
      }
      ${linkButton}
    </div>`;
}

/** The end of the card: removing the person from every file at once. */
export function removalSection(data, draft) {
  if (draft.link || draft.split) return '';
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
