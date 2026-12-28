import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { conflictChoice } from './conflict-choice.js';
import { fromFiles, namesOf } from './conflicts.js';
import { closeButton, entryLine } from './entry.js';
import { LABELS, showSample } from './labels.js';
import { personFields, personHeader } from './person-fields.js';
import { closeRelatives } from './relations.js';

// ---- Different values from files ----
function groupNote({ data }, { link }, group) {
  if (link?.sharedFiles.length) return fromFiles(group.spots);
  return group.files.length ? fromFiles(namesOf(data, group.files)) : tr`From several files`;
}

/** The first value is the one the site shows. */
const fieldChoice = (app, draft, conflicts) => (field) =>
  conflicts.has(field) &&
  conflictChoice(
    LABELS[field],
    conflicts.get(field).map((group, i) => ({
      attributes: html`data-take="${field}" data-index="${i}"`,
      content: showSample(field, group.value),
      note: [groupNote(app, draft, group), i === 0 && tr`shown now`].filter(Boolean).join(' · '),
    })),
  );

// ---- Parts of the form ----
function linkSection(app, { link }) {
  if (!link) return '';
  const hint = link.conflicts.size
    ? tr`Under the fields where the entries differ, click the correct value or type another one.`
    : tr`The entries do not differ.`;
  return html`<section>
    <h3>Link to entry</h3>
    <ul class="rel">
      <li>
        <span class="chip">${entryLine(app, app.ix.byId.get(link.id))}</span>
        <button type="button" class="pill" data-link>Change</button>
        <button type="button" class="pill round plain" data-unlink aria-label="Undo link" title="Undo link">
          ${icon('close')}
        </button>
      </li>
    </ul>
    <p class="hint">${hint} They will be joined when you close this card or click someone else.</p>
  </section>`;
}

export function editForm(app, draft, conflicts) {
  const choice = fieldChoice(app, draft, conflicts);
  return html`<form novalidate>
    ${closeButton} ${personHeader(draft, html`<h2 data-name>${fullName(draft.base)}</h2>`)} ${choice('photo')}
    ${linkSection(app, draft)}
    <section data-files></section>
    ${personFields(app, draft, { choice, relatives: closeRelatives(app.ix, draft.id) })}
    <div class="relations" data-relations></div>
    <section class="removal" data-removal></section>
    <p class="err" role="alert" hidden></p>
  </form>`;
}
