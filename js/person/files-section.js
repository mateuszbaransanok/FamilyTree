import { numberOf } from '../data/tree-format.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { isLeaving, saveTargets } from './draft.js';

function sharedNote(data, draft, index) {
  const [first, second] = [draft.id, draft.link.id].map((id) => numberOf(data.copy(id, index).id));
  return tr`Both entries are here (id ${first} and ${second}). One will stay.`;
}

/** What will happen in this file after saving. */
function targetNote(data, draft, { index, canEdit, hasPerson, id }) {
  if (draft.removeFrom.has(id)) return tr`The person will be removed from here`;
  if (!canEdit) return tr`View only, you cannot change it`;
  if (draft.link?.sharedFiles.includes(index)) return sharedNote(data, draft, index);
  if (!hasPerson) return draft.saveTo.has(id) && tr`The person will be added here`;
  return !draft.saveTo.has(id) && tr`Stays unchanged`;
}

function targetAction(data, draft, { id, name, canEdit, hasPerson }) {
  if (data.files.length === 1) return ''; // the button at the end of the card does it
  if (draft.removeFrom.has(id))
    return html`<button
      type="button"
      class="pill round plain"
      data-restore-file="${id}"
      aria-label="Restore the person in the file ${name}"
      title="Restore"
    >
      ${icon('undo')}
    </button>`;
  if (draft.link || !hasPerson || !canEdit) return '';
  return html`<button
    type="button"
    class="pill round plain delete"
    data-remove-file="${id}"
    aria-label="Remove the person from file ${name}"
    title="Remove the person from this file"
  >
    ${icon('trash')}
  </button>`;
}

function targetMark(data, draft, { id, index, canEdit }) {
  if (!canEdit) return html`<i class="file-mark">${icon('eye')}</i>`;
  if (data.files.length === 1) return html`<i class="file-mark">${icon('table')}</i>`;
  const isLocked = draft.removeFrom.has(id) || draft.link?.sharedFiles.includes(index);
  return html`<input
    type="checkbox"
    data-save-to="${id}"
    ${isLocked && html`disabled`}
    ${draft.saveTo.has(id) && html`checked`}
  />`;
}

function targetRow(data, draft, target) {
  const { id, name } = target;
  const note = targetNote(data, draft, target);
  return html`<li class="row ${draft.removeFrom.has(id) && 'out'}">
    <label class="check"
      >${targetMark(data, draft, target)}<span
        ><b>${name}</b>${note && html`<small>${note}</small>`}</span
      ></label
    >
    ${targetAction(data, draft, target)}
  </li>`;
}

const targetGroup = (data, draft, title, targets) =>
  targets.length > 0 &&
  html`<div class="file-group">
    ${title && html`<h4>${title}</h4>`}
    <ul>
      ${targets.map((target) => targetRow(data, draft, target))}
    </ul>
  </div>`;

const sameEntryHelp = html`<details>
  <summary>How does the site know it is the same person?</summary>
  <p class="hint">It joins entries from different files when they have:</p>
  <ul class="plain hint">
    <li>the same e-mail address, or</li>
    <li>
      the same first name (the second one may be missing), birth surname, year or date of birth, and place of
      birth (it may be empty).
    </li>
  </ul>
  <p class="hint">
    <b>To join</b> entries that differ, for example by a typo, use the button above. <b>To separate</b> two
    people, leave one file ticked and correct this data in it.
  </p>
</details>`;

/** One place for choosing files to save in, adding the person to a file, removing and linking. */
export function filesSection(data, draft) {
  const isMany = data.files.length > 1;
  const canLink = !draft.link && data.people.length > 1;
  const targets = saveTargets(data, draft.base);
  const holding = targets.filter((target) => target.hasPerson);
  const others = targets.filter((target) => !target.hasPerson);
  return html`<h3>${isMany ? tr`Files` : tr`File`}</h3>
    ${isMany && html`<p class="hint">Changes go only to the ticked files.</p>`}
    ${targetGroup(data, draft, isMany && tr`This person is in`, holding)}
    ${targetGroup(data, draft, tr`Also add to`, others)}
    ${
      canLink &&
      html`<button type="button" class="chip add" data-link>
        <i>${icon('link')}</i
        ><span
          >Link to another entry of this person<small>When the same person is in the tree twice</small></span
        >
      </button>`
    }
    ${isMany && sameEntryHelp}`;
}

/** The end of the card: removing the person from every file at once. */
export function removalSection(data, draft) {
  if (draft.link) return '';
  if (!isLeaving(data, draft))
    return html`<button type="button" class="btn danger" data-remove-person>
      ${icon('trash')}<span>Remove person</span>
    </button>`;
  const staysIn = saveTargets(data, draft.base).filter((target) => target.hasPerson && !target.canEdit);
  return html`<p class="hint">
      ${
        staysIn.length
          ? tr`After saving, this person will stay only in the files you cannot change: ${staysIn.map(({ name }) => name).join(', ')}.`
          : tr`After saving, this person will disappear from the tree together with their relations.`
      }
    </p>
    <button type="button" class="btn" data-restore-person>
      ${icon('undo')}<span>Restore person</span>
    </button>`;
}
