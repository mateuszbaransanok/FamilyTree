import { warningLine } from '../ui/feedback.js';
import { COUPLE_KINDS } from '../family/kinds.js';
import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { groupBy } from '../lib/collections.js';
import { html } from '../ui/dom.js';
import { selectOptions } from '../ui/form.js';
import { iconButton } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { conflictChoice } from './conflict-choice.js';
import { fileNames, fromFiles, missingIn, namesAt, notSavedText, parentErrors } from './conflicts.js';
import { isBiologicalIn, isRemoved, ownFiles } from './draft.js';
import { relativeChip } from './entry.js';
import { filesWithOtherKind } from './kept-values.js';
import { kindName } from './labels.js';
import {
  RELATIONS,
  filesWithout,
  holdersOf,
  kindDiffsOf,
  kindOf,
  parentWords,
  relationId,
  relationWord,
  skippedRelatives,
} from './relations.js';
import { removedRelatives } from './removed-people.js';
import { removedSince, withRemoved } from './removed-relations.js';
import { inOneLine } from '../lib/text.js';

// ---- What can be disconnected ----
/** A relationship stored in a view-only file cannot be removed: the tree would still show it. */
const lockedIn = ({ data }, id, relation, other) =>
  holdersOf(data, id, relation, other).filter((file) => !data.files[file].canEdit);

const isRemovable = (app, id, relation, other) => !lockedIn(app, id, relation, other).length;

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

/** A kind of relationship given differently in the files. The one clicked goes to all the files. While linking, the one of the person it started from is first. */
function kindConflict({ ix, data }, draft, relation, other) {
  const diffs = kindDiffsOf(data, draft.id, relation, other);
  if (!diffs.length) return '';
  const key = relationId(relation, other);
  const others = diffs.map((diff) => diff.file);
  const agreeing = holdersOf(data, draft.id, relation, other).filter((file) => !others.includes(file));
  const options = [
    [kindOf(ix, draft.id, relation, other), fileNames(data, agreeing) || tr`Shown now`],
    ...[...groupBy(diffs, (diff) => diff.kind)].map(([kind, list]) => [
      kind,
      fileNames(
        data,
        list.map((diff) => diff.file),
      ),
    ]),
  ];
  const first = draft.link?.kinds[key];
  options.sort(([a], [b]) => (b === first) - (a === first));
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

/** Only some files have this relationship: write it to the others too, or remove it. */
function gapChoice(app, draft, relation, other) {
  const { ix, data } = app;
  const without = filesWithout(data, draft.id, relation, other);
  if (!without.length) return '';
  const key = relationId(relation, other);
  const toFill = without.filter((file) => data.files[file].canEdit);
  const canRemove = isRemovable(app, draft.id, relation, other);
  if (!toFill.length && !canRemove) return warningLine(missingIn(data, without));
  const holders = holdersOf(data, draft.id, relation, other);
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
      note: fromFiles(namesAt(data, holders)),
    },
  ].filter(Boolean);
  return conflictChoice(fullName(ix.byId.get(other)), options, { text: missingIn(data, without) });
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

/** Says after a click why the relation cannot be removed. `files`: names of those that hold it. */
const lockedButton = (p, files) =>
  iconButton('trash', tr`This relation cannot be removed`, html`data-locked-relation="${files}"`, {
    label: tr`This relation cannot be removed: ${fullName(p)}`,
    className: 'locked',
  });

/** Removed earlier, before moving on from the card. */
function earlierRow({ ix }, draft, relation, other) {
  const p = ix.byId.get(other);
  const key = relationId(relation, other);
  const kind = draft.restoredRelations.get(key);
  if (!kind) return removedRow(p, key);
  return html`<li>
    ${relativeChip(p, inOneLine(relationWord(p.sex, relation, kind), lifespan(p)))} ${removeButton(p, key)}
  </li>`;
}

function currentRow(app, draft, relation, other) {
  const { ix, data } = app;
  const p = ix.byId.get(other);
  const key = relationId(relation, other);
  if (isRemoved(draft, relation, other)) return removedRow(p, key);
  const holders = holdersOf(data, draft.id, relation, other);
  const locked = lockedIn(app, draft.id, relation, other);
  const canEdit = ownFiles(data, draft.base).length > 0;
  const keeping = filesWithOtherKind(app, draft, relation, other);
  const canChangeKind = !holders.length || holders.some((file) => data.files[file].canEdit);
  const word =
    !canChangeKind &&
    relation !== 'partner' &&
    relationWord(p.sex, relation, kindOf(ix, draft.id, relation, other));
  return html`<li>
    ${relativeChip(p, inOneLine(word, lifespan(p)))}
    ${canEdit && (locked.length ? lockedButton(p, fileNames(data, locked)) : removeButton(p, key))}
    ${canChangeKind && kindSelect(app, draft, relation, other)}
    ${canChangeKind && kindConflict(app, draft, relation, other)}
    ${keeping.length > 0 && warningLine(notSavedText(data, keeping))}
    ${gapChoice(app, draft, relation, other)}
  </li>`;
}

/** A section of the card in edit mode: the relatives, and below them a button that adds another one. */
export const relationSection = (relation, rows) =>
  html`<section>
    <h3>${RELATIONS[relation].title}</h3>
    <ul class="rel">
      ${rows}
      <li>
        <button type="button" class="chip add" data-add="${relation}">
          <i>${icon('plus')}</i>Add ${RELATIONS[relation].whom}
        </button>
      </li>
    </ul>
  </section>`;

/** Someone whom the tree leaves out until one of the parents is removed or changed. */
function skippedRow({ ix, data }, draft, relation, { other, kind, files }) {
  const p = ix.byId.get(other);
  const key = relationId(relation, other);
  if (isRemoved(draft, relation, other)) return removedRow(p, key);
  const canEdit = ownFiles(data, draft.base).length > 0;
  const locked = files.filter((file) => !data.files[file].canEdit);
  return html`<li>
    ${relativeChip(p, inOneLine(relationWord(p.sex, relation, kind), lifespan(p)))}
    ${canEdit && (locked.length ? lockedButton(p, fileNames(data, locked)) : removeButton(p, key))}
  </li>`;
}

/** Parents, partners or children in edit mode: current ones and those removed in the draft. */
export function relationEditor(app, draft, relation) {
  const { ix } = app;
  const removed = removedSince(app, draft.id, relation);
  const rowOf = (other) => (removed.has(other) ? earlierRow : currentRow)(app, draft, relation, other);
  const skipped = skippedRelatives(app, draft.id, relation);
  const isKept = (parent) =>
    skipped.some(({ other }) => other === parent)
      ? !isRemoved(draft, 'parent', parent)
      : isBiologicalIn(ix, draft, parent);
  const errors = relation === 'parent' ? parentErrors(app, draft.id, isKept) : [];
  return relationSection(relation, [
    ...withRemoved(app, draft.id, relation, removed).map(rowOf),
    ...skipped.map((entry) => skippedRow(app, draft, relation, entry)),
    ...errors.map((error) => html`<li>${error}</li>`),
    ...removedRelatives(app, draft.id, relation).map(removedPersonRow),
  ]);
}
