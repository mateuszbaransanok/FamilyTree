// Confirming a save: where the change goes, what it replaces and what will still not be visible.
import { FIELDS, FIELD_NAMES, equal, shownValue, valueOf } from '../data/fields.js';
import { IDENTITY, isKnown, samePerson } from '../data/match.js';
import { planTransfer } from '../data/transfer.js';
import { numberOf } from '../data/tree-format.js';
import { linkEnds, linkKey } from '../family/links.js';
import { fullName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { shorten } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { copiesOf, fileNames, warningLine } from './conflicts.js';
import { saveTargets } from './draft.js';
import { LABELS, showValue } from './labels.js';
import { splitRelationId } from './relations.js';

// ---- List of changes ----
const oldValue = (value) => (value ? html`<span class="old">${shorten(value)}</span>` : html`<i>empty</i>`);
const newValue = (value) => (value ? html`<b>${shorten(value)}</b>` : html`<i>empty</i>`);
const changeLine = ({ text, sign = '', label, from, to }) =>
  text
    ? html`<li class="${sign}">${text}</li>`
    : html`<li>
        <small>${label}</small>
        <span>${from !== undefined && html`${oldValue(from)} → `}${newValue(to)}</span>
      </li>`;

export const changeList = (lines) =>
  html`<ul class="list diff">
    ${lines.map(changeLine)}
  </ul>`;

// ---- Effects of saving ----
const chosenTargets = (data, p, saveTo) => saveTargets(data, p).filter((target) => saveTo.has(target.id));
const quotedField = (field, value) => tr`${LABELS[field].toLowerCase()} “${showValue(field, value)}”`;

function replacedValues(data, p, next, copies, fields) {
  return copies.flatMap(({ file, copy }) =>
    fields
      .map((field) => [field, valueOf(copy, field)])
      .filter(
        ([field, value]) =>
          value && !equal(field, value, valueOf(p, field)) && !equal(field, value, valueOf(next, field)),
      )
      .map(([field, value]) => `${data.files[file].name}: ${quotedField(field, value)}`),
  );
}

function hiddenChanges(p, next, patch, copies, targets, fields) {
  const isChosen = (file) => targets.some((target) => target.index === file);
  const after = [
    ...copies.map(({ file, copy }) => ({ file, copy: isChosen(file) ? { ...copy, ...patch } : copy })),
    ...targets.filter((target) => !target.hasPerson).map(({ index }) => ({ file: index, copy: next })),
  ]
    .sort((a, b) => a.file - b.file)
    .map((x) => x.copy);
  return fields
    .map((field) => [field, shownValue(after, field)])
    .filter(([field, value]) => !equal(field, value, valueOf(next, field)))
    .map(([field, value]) => quotedField(field, value));
}

/** Relationships of this person: [{ relative, files }], where `files` are those that have it. */
const relationsOf = (data, p) =>
  [...data.parentChild, ...data.partnerships]
    .filter((link) => linkEnds(link).includes(p.id))
    .map((link) => ({
      relative: data.byId.get(linkEnds(link).find((id) => id !== p.id)),
      files: data.holders.get(linkKey(link)),
    }));

/** Relatives who will stay with only one of the two, because the site could not recognise them in the files of the other. */
function relativesLeft(data, p, sides) {
  const isKnownSomewhere = (x) => isKnown(x) || x.sources.some((file) => data.emailIn(x.id, file));
  const isAbsent = (x) => sides.some((side) => !side.some((file) => x.sources.includes(file)));
  return unique(relationsOf(data, p).map(({ relative }) => relative)).filter(
    (x) => !isKnownSomewhere(x) && isAbsent(x),
  );
}

/** With all the files open they would have three biological parents, so the tree leaves one of the relations out. */
function childrenOfTwo(data, p) {
  const biological = data.parentChild.filter((link) => link.kind === 'biological');
  return biological
    .filter(
      ({ parent_id: parent, child_id: child }) =>
        parent === p.id && biological.filter((link) => link.child_id === child).length > 1,
    )
    .map((link) => data.byId.get(link.child_id));
}

/** `targets`: the changed files, or null when the entry joins someone else and leaves the family. */
const separationNote = (data, p, separated, targets) => {
  const sides = targets && [targets.map((target) => target.index), separated];
  const left = targets ? relativesLeft(data, p, sides) : [];
  const lacksRelations = (file) =>
    relationsOf(data, p).some(({ relative, files }) => !left.includes(relative) && !files.includes(file));
  const lacking = targets ? separated.filter(lacksRelations) : [];
  const toFill = lacking.filter((file) => data.files[file].canEdit);
  const locked = lacking.filter((file) => !data.files[file].canEdit);
  const children = targets ? childrenOfTwo(data, p).filter((child) => !left.includes(child)) : [];
  return html`${warningLine(
    tr`They will be two separate people, because the current data stays in the ${separated.length > 1 ? tr`files|in files` : tr`file|in a file`} ${fileNames(data, separated)}.`,
  )}
  ${targets && !locked.length && html`<p>Both will have the same parents, partners and children.</p>`}
  ${toFill.length > 0 && html`<p>${tr`Missing relations will also be added to: ${fileNames(data, toFill)}.`}</p>`}
  ${
    locked.length > 0 &&
    warningLine(
      tr`You can only view ${fileNames(data, locked)}, so the relations missing there cannot be added.`,
    )
  }
  ${
    children.length > 0 &&
    warningLine(
      tr`The tree will show only with one of them: ${children.map(fullName).join(', ')}. A person can have two biological parents, and these already have them. The file will keep the relation.`,
    )
  }
  ${
    left.length > 0 &&
    warningLine(
      tr`Only one of them will keep: ${left.map(fullName).join(', ')}. To keep them in both, first fill in their year of birth or e-mail address.`,
    )
  }`;
};

/** Whom the site will stop joining and whom it will start to, because the data it recognises people by has changed. */
function identityEffects(app, p, patch, copies, targets, account) {
  const { data } = app;
  if (account === undefined && !IDENTITY.some((key) => key in patch)) return { separated: [], joined: [] };
  const isChosen = (file) => targets.some((target) => target.index === file);
  const first = copies.find(({ file }) => isChosen(file));
  const card = { ...(first ? first.copy : p), ...patch };
  const currentEmail = first ? data.emailIn(p.id, first.file) : app.access.accounts[p.id];
  const email = account ?? currentEmail;
  const hasSameEmail = (id, file) => !!email && data.emailIn(id, file) === email;
  return {
    separated: copies
      .filter(({ file, copy }) => !isChosen(file) && !samePerson(card, copy) && !hasSameEmail(p.id, file))
      .map(({ file }) => file),
    joined: data.people
      .filter((q) => q.id !== p.id && !q.sources.some(isChosen))
      .map((q) => ({ person: q, byEmail: q.sources.some((file) => hasSameEmail(q.id, file)) }))
      .filter(({ person, byEmail }) => byEmail || samePerson(card, person)),
  };
}

/** Relatives who are in none of the files the person moves to, so no file will have the relation. */
function relativesLost(data, p, targets, { removeFrom, removedRelations = [] }) {
  const positions = (list) => list.map((file) => data.files.findIndex(({ id }) => id === file));
  const added = targets.filter((target) => !target.hasPerson).map((target) => target.index);
  if (!added.length) return [];
  const { lost } = planTransfer(data, [p.id], positions([...removeFrom]), added, { keeping: [] });
  const removed = new Set([...removedRelations].map((key) => splitRelationId(key)[1]));
  return unique(lost.map(({ pair }) => pair.find((id) => id !== p.id)))
    .filter((id) => !removed.has(id))
    .map((id) => data.byId.get(id));
}

export function saveNote(app, p, patch, draft, account) {
  const { data } = app;
  const { saveTo, removeFrom } = draft;
  if (data.files.length < 2) return '';
  const next = { ...p, ...patch };
  const targets = chosenTargets(data, p, saveTo);
  const fields = FIELD_NAMES.filter((field) => FIELDS[field].some((key) => key in patch));
  const copies = copiesOf(data, p).filter(({ file }) => !removeFrom.has(data.files[file].id));
  const chosenCopies = copies.filter(({ file }) => targets.some((target) => target.index === file));
  const replaced = replacedValues(data, p, next, chosenCopies, fields);
  const hidden = hiddenChanges(p, next, patch, copies, targets, fields);
  const { separated, joined } = identityEffects(app, p, patch, copies, targets, account);
  const lost = relativesLost(data, p, targets, draft);
  return html`${
    lost.length > 0 &&
    warningLine(
      tr`Relations with these people will be lost, because they are not in the new file: ${lost.map(fullName).join(', ')}. To keep them, use “Move people” in “Files”.`,
    )
  }
  ${
    replaced.length > 0 &&
    html`<p><b>It will also replace other data:</b></p>
      <ul class="plain">
        ${replaced.map((text) => html`<li>${text}</li>`)}
      </ul>`
  }
  ${separated.length > 0 && separationNote(data, p, separated, joined.length ? null : targets)}
  ${joined.map(
    ({ person, byEmail }) =>
      html`<p>
        Will be joined with the person who has ${byEmail ? tr`the same e-mail address` : tr`the same data`}:
        <b>${nameWithYears(person)}</b> (${fileNames(data, person.sources)}).
      </p>`,
  )}
  ${
    !separated.length &&
    hidden.length > 0 &&
    warningLine(
      tr`The tree will still show: ${hidden.join(', ')}, because a file not included in this change says so.`,
    )
  }`;
}

/** Names of the files being saved. With a single open file there is nothing to say. */
export const savedIn = (data, p, saveTo) =>
  data.files.length > 1 &&
  chosenTargets(data, p, saveTo)
    .map((target) => target.name)
    .join(', ');

export function linkNote({ data }, draft) {
  const { id, base, link, values, resolved } = draft;
  const next = { ...base, ...values };
  const numberIn = (file, personId) => numberOf(data.copy(personId, file).id);
  const unresolved = [...link.conflicts.keys()].filter(
    (field) => field !== 'account' && !resolved.has(field) && valueOf(base, field) === valueOf(next, field),
  );
  return html`${link.sharedFiles.map(
    (file) =>
      html`<p>
        One entry (id ${numberIn(file, id)}) will stay in file ${data.files[file].name}, with the parents,
        partners and children of both. The other one (id ${numberIn(file, link.id)}) will be removed.
      </p>`,
  )}
  ${
    unresolved.length > 0 &&
    warningLine(
      tr`The files will still differ: ${unresolved.map((field) => LABELS[field].toLowerCase()).join(', ')}. You can settle this now or later.`,
    )
  }`;
}
