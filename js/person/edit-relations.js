import { COUPLE_KINDS } from '../family/kinds.js';
import { relationKey } from '../family/links.js';
import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';
import { html } from '../ui/dom.js';
import { selectOptions } from '../ui/form.js';
import { iconButton } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { conflictChoice } from './conflict-choice.js';
import { fileNames, fromFiles, missingIn, namesOf, warningLine } from './conflicts.js';
import { isRemoved } from './draft.js';
import { relativeChip } from './entry.js';
import { kindName } from './labels.js';
import {
  RELATIONS,
  filesWithout,
  kindDiffsOf,
  kindOf,
  parentWords,
  relationId,
  relationWord,
  relatives,
} from './relations.js';
import { removedRelatives } from './removed-people.js';
import { removedSince, withRemoved } from './removed-relations.js';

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
  return html`<drop-list class="state" data-kind="${key}" aria-label="${label}: ${fullName(p)}">
    ${selectOptions(Object.entries(names), selected)}
  </drop-list>`;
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

/** Only some files have this relationship: write it to the ticked ones too, or remove it. */
function gapChoice(app, draft, relation, other) {
  const { ix, data } = app;
  const without = filesWithout(data, draft.id, relation, other);
  if (!without.length) return '';
  const key = relationId(relation, other);
  const toFill = without.filter((file) => draft.saveTo.has(data.files[file].id));
  const canRemove = isRemovable(app, draft, relation, other);
  if (!toFill.length && !canRemove) return warningLine(missingIn(data, without));
  const holders = data.holders.get(relationKey(relation, draft.id, other));
  const options = [
    toFill.length > 0 && {
      attributes: html`data-keep-relation="${key}"`,
      content: tr`Keep the relation`,
      note: tr`Add to: ${fileNames(data, toFill)}`,
      isChosen: draft.keptRelations.has(key),
    },
    canRemove && {
      attributes: html`data-toggle-relation="${key}"`,
      content: tr`Remove relation`,
      note: fromFiles(namesOf(data, holders)),
    },
  ].filter(Boolean);
  return conflictChoice(fullName(ix.byId.get(other)), options, {
    open: tr`${missingIn(data, without)}. Keep this relation or remove it?`,
    done: tr`${missingIn(data, without)}. It will be added.`,
  });
}

// ---- Rows ----
function removedRow(p, key) {
  return html`<li class="out">
    ${relativeChip(p, tr`relation to be removed`)}
    ${iconButton('undo', tr`Restore`, html`data-toggle-relation="${key}"`, { label: tr`Restore: ${fullName(p)}` })}
  </li>`;
}

/** The whole person is to be removed, so they come back together with the relation. */
const removedPersonRow = (p) =>
  html`<li class="out">
    ${relativeChip(p, tr`person to be removed`)}
    ${iconButton('undo', tr`Restore the person`, html`data-restore-person="${p.id}"`, { label: tr`Restore: ${fullName(p)}` })}
  </li>`;

const removeButton = (p, key) =>
  iconButton('trash', tr`Remove relation`, html`data-toggle-relation="${key}"`, {
    label: tr`Remove relation: ${fullName(p)}`,
    className: 'delete',
  });

/** Removed earlier, before moving on from the card. */
function earlierRow({ ix }, draft, relation, other) {
  const p = ix.byId.get(other);
  const key = relationId(relation, other);
  const kind = draft.restoredRelations.get(key);
  if (!kind) return removedRow(p, key);
  return html`<li>
    ${relativeChip(p, [relationWord(p.sex, relation, kind), lifespan(p)].filter(Boolean).join(' · '))}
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
    ${relativeChip(p, [word, lifespan(p)].filter(Boolean).join(' · '))}
    ${isRemovable(app, draft, relation, other) && removeButton(p, key)}
    ${canChangeKind && kindSelect(app, draft, relation, other)}
    ${canChangeKind && kindConflict(app, draft, relation, other)} ${gapChoice(app, draft, relation, other)}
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
      ${removedRelatives(app, draft.id, relation).map(removedPersonRow)}
      ${fromTwin.map((other) => html`<li>${relativeChip(ix.byId.get(other), tr`will come from the other entry`)}</li>`)}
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
