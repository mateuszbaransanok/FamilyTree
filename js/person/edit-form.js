import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { iconButton } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { conflictChoice } from './conflict-choice.js';
import { fromFiles, namesAt } from './conflicts.js';
import { closeButton, entryLine } from './entry.js';
import { LABELS, showSample } from './labels.js';
import { personFields, personHeader } from './person-fields.js';
import { closeRelatives } from './relations.js';

// ---- Different values from files ----
function groupNote({ data }, { link }, group) {
  if (group.isTyped) return tr`Entered now`;
  if (link?.sharedFiles.length) return fromFiles(group.spots);
  return group.files.length ? fromFiles(namesAt(data, group.files)) : tr`From several files`;
}

/** Fields without a name of their own to put a triangle next to say what differs, see js/person/edit.js. */
const DIFFER = {
  photo: () => tr`The photos differ.`,
  grave_photo: () => tr`The photos of the grave differ.`,
  grave_pin: () => tr`The location of the grave differs.`,
};

/** Each value with the file it comes from. */
const fieldChoice = (app, draft, conflicts) => (field) => {
  if (!conflicts.has(field)) return false;
  const text = DIFFER[field]?.();
  return conflictChoice(
    LABELS[field],
    conflicts.get(field).map((group, i) => ({
      attributes: html`data-take="${field}" data-index="${i}"`,
      content: showSample(field, group.value),
      note: groupNote(app, draft, group),
    })),
    text ? { open: text, done: text } : {},
  );
};

// ---- Parts of the form ----
function linkSection(app, { link }) {
  if (!link) return '';
  const hint = link.conflicts.size
    ? tr`Under the fields where the entries differ, click the correct value or type another one.`
    : tr`The entries do not differ.`;
  return html`<section>
    <h3>
      Joining with entry
      <help-tip>${hint} They will be joined when you close the card or click someone else.</help-tip>
    </h3>
    <ul class="rel">
      <li>
        <span class="chip">${entryLine(app, app.ix.byId.get(link.id))}</span>
        ${iconButton('edit', tr`Change`, html`data-link`)}
        ${iconButton('close', tr`Undo joining`, html`data-unlink`)}
      </li>
    </ul>
  </section>`;
}

const namesOfFields = (conflicts) =>
  [...conflicts.keys()].map((field) => LABELS[field].toLowerCase()).join(', ');

export function editForm(app, draft, conflicts, isLocked) {
  const choice = fieldChoice(app, draft, conflicts);
  return html`<form novalidate>
    ${closeButton} ${personHeader(draft, html`<h2 data-name>${fullName(draft.base)}</h2>`)}
    ${
      isLocked &&
      html`<div class="warn">
        ${icon('info')}<span
          >You may not edit any file with this person, so their card cannot be changed.</span
        >
      </div>`
    }
    ${
      draft.typed?.size > 0 &&
      html`<div class="warn">
        ${icon('warn')}<span
          >${tr`This person is already in the tree with other data: ${namesOfFields(draft.typed)}. Choose the correct values.`}</span
        >
      </div>`
    }
    <div data-twin></div>
    ${choice('photo')} ${linkSection(app, draft)}
    ${personFields(app, draft, { choice, relatives: closeRelatives(app.ix, draft.id) })}
    <div class="relations" data-relations></div>
    <section class="entries" data-files></section>
    <section class="removal" data-removal></section>
  </form>`;
}
