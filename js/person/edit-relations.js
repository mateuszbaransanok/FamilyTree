import { COUPLE_KINDS } from '../family/kinds.js';
import { relationKey } from '../family/links.js';
import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';
import { html } from '../ui/dom.js';
import { selectOptions } from '../ui/form.js';
import { icon } from '../ui/icons.js';
import { conflictChoice } from './conflict-choice.js';
import { fromFiles, namesOf } from './conflicts.js';
import { isRemoved } from './draft.js';
import { personLine } from './entry.js';
import { kindName } from './labels.js';
import {
  RELATIONS,
  kindDiffsOf,
  kindOf,
  parentWords,
  relationId,
  relationWord,
  relatives,
} from './relations.js';
import { removedSince, withRemoved } from './removed-relations.js';

/** Two clicks, so that nobody leaves the card by accident. */
const chip = (p, note) =>
  html`<button type="button" class="chip" data-go="${p.id}" title="Double-click to go to this person">
    ${personLine(p, note)}
  </button>`;

// ---- What can be disconnected ----
/** A relationship stored in a view-only file cannot be removed. */
const isLocked = ({ data }, id, relation, other) =>
  (data.holders.get(relationKey(relation, id, other)) || []).some((file) => !data.files[file].canEdit);

/** The tree always shows the parents of a shared child together, so for them only the kind of relationship can change. */
function isRemovable(app, draft, relation, other) {
  const { ix, data } = app;
  const { id } = draft;
  if (isLocked(app, id, relation, other)) return false;
  if (relation !== 'partner') return true;
  const hasSharedChild = ix
    .children(id)
    .some((child) => ix.together(id, other, child) && !isRemoved(draft, 'child', child));
  return data.holders.has(relationKey(relation, id, other)) && !hasSharedChild;
}

// ---- Kind of relationship ----
function kindSelect({ ix }, draft, relation, other) {
  const p = ix.byId.get(other);
  const key = relationId(relation, other);
  const names =
    relation === 'partner' ? COUPLE_KINDS : parentWords(relation === 'parent' ? p.sex : draft.values.sex);
  const label = relation === 'partner' ? tr`Type of relationship` : tr`Type of relation`;
  const selected = draft.changedKinds.get(key) || kindOf(ix, draft.id, relation, other);
  return html`<select class="state" data-kind="${key}" aria-label="${label}: ${fullName(p)}">
    ${selectOptions(Object.entries(names), selected)}
  </select>`;
}

/** A kind of relationship given differently in the files. The one clicked goes to all ticked files. */
function kindConflict({ ix, data }, draft, relation, other) {
  const diffs = kindDiffsOf(data, draft.id, relation, other);
  if (!diffs.length) return '';
  const key = relationId(relation, other);
  const options = [
    [kindOf(ix, draft.id, relation, other), tr`Shown now`],
    ...[...groupBy(diffs, (diff) => diff.kind)].map(([kind, list]) => [
      kind,
      fromFiles(
        namesOf(
          data,
          list.map((diff) => diff.file),
        ),
      ),
    ]),
  ];
  return conflictChoice(
    fullName(ix.byId.get(other)),
    options.map(([kind, note]) => ({
      attributes: html`data-take-kind="${key} ${kind}"`,
      content: kindName(relation, kind),
      note,
      isChosen: draft.changedKinds.get(key) === kind,
    })),
  );
}

// ---- Rows ----
function removedRow(p, key) {
  return html`<li class="out">
    ${chip(p, tr`relation to be removed`)}
    <button
      type="button"
      class="pill round plain"
      data-toggle-relation="${key}"
      aria-label="Restore: ${fullName(p)}"
      title="Restore"
    >
      ${icon('undo')}
    </button>
  </li>`;
}

const removeButton = (p, key) =>
  html`<button
    type="button"
    class="pill round plain delete"
    data-toggle-relation="${key}"
    aria-label="Remove relation: ${fullName(p)}"
    title="Remove relation"
  >
    ${icon('close')}
  </button>`;

/** Removed earlier, before moving on from the card. */
function earlierRow({ ix }, draft, relation, other) {
  const p = ix.byId.get(other);
  const key = relationId(relation, other);
  const kind = draft.restoredRelations.get(key);
  if (!kind) return removedRow(p, key);
  return html`<li>
    ${chip(p, [relationWord(p.sex, relation, kind), lifespan(p)].filter(Boolean).join(' · '))}
    ${removeButton(p, key)}
  </li>`;
}

function currentRow(app, draft, relation, other) {
  const { ix, data } = app;
  const p = ix.byId.get(other);
  const key = relationId(relation, other);
  if (isRemoved(draft, relation, other)) return removedRow(p, key);
  const holders = data.holders.get(relationKey(relation, draft.id, other)) || [];
  const canChangeKind = !holders.length || holders.some((file) => data.files[file].canEdit);
  const word =
    !canChangeKind &&
    relation !== 'partner' &&
    relationWord(p.sex, relation, kindOf(ix, draft.id, relation, other));
  return html`<li>
    ${chip(p, [word, lifespan(p)].filter(Boolean).join(' · '))}
    ${isRemovable(app, draft, relation, other) && removeButton(p, key)}
    ${canChangeKind && kindSelect(app, draft, relation, other)}
    ${canChangeKind && kindConflict(app, draft, relation, other)}
  </li>`;
}

/** Parents, partners or children in edit mode: current ones and those removed in the draft. */
export function relationEditor(app, draft, relation) {
  const { ix } = app;
  const { title, whom } = RELATIONS[relation];
  const current = relatives(ix, draft.id, relation);
  const removed = removedSince(app, draft.id, relation);
  const rowOf = (other) => (removed.has(other) ? earlierRow : currentRow)(app, draft, relation, other);
  const fromTwin = draft.link
    ? relatives(ix, draft.link.id, relation).filter((x) => !current.includes(x))
    : [];
  const isTied = (other) =>
    !isRemoved(draft, relation, other) &&
    !isLocked(app, draft.id, relation, other) &&
    !isRemovable(app, draft, relation, other);
  return html`<section>
    <h3>${title}</h3>
    <ul class="rel">
      ${withRemoved(app, draft.id, relation, removed).map(rowOf)}
      ${fromTwin.map((other) => html`<li>${chip(ix.byId.get(other), tr`will come from the other entry`)}</li>`)}
      <li>
        <button type="button" class="chip add" data-add="${relation}">
          <i>${icon('plus')}</i>Add ${whom}
        </button>
      </li>
    </ul>
    ${
      relation === 'partner' &&
      current.some(isTied) &&
      html`<p class="hint">
        A partner with shared children cannot be removed. You can change the type of relationship.
      </p>`
    }
  </section>`;
}
