// Confirming a save: where the change goes, what it replaces and what will still not be visible.
import { FIELDS, FIELD_NAMES, equal, shownValue, valueOf } from '../data/fields.js';
import { IDENTITY, samePerson } from '../data/match.js';
import { numberOf } from '../data/tree-format.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { shorten } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { copiesOf, fileNames, warningLine } from './conflicts.js';
import { saveTargets } from './draft.js';
import { LABELS, showValue } from './labels.js';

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

export function saveNote(app, p, patch, { saveTo, removeFrom }, account) {
  const { data } = app;
  if (data.files.length < 2) return '';
  const next = { ...p, ...patch };
  const targets = chosenTargets(data, p, saveTo);
  const fields = FIELD_NAMES.filter((field) => FIELDS[field].some((key) => key in patch));
  const copies = copiesOf(data, p).filter(({ file }) => !removeFrom.has(data.files[file].id));
  const chosenCopies = copies.filter(({ file }) => targets.some((target) => target.index === file));
  const replaced = replacedValues(data, p, next, chosenCopies, fields);
  const hidden = hiddenChanges(p, next, patch, copies, targets, fields);
  const { separated, joined } = identityEffects(app, p, patch, copies, targets, account);
  return html`${
    replaced.length > 0 &&
    html`<p><b>It will also replace other data:</b></p>
      <ul class="plain">
        ${replaced.map((text) => html`<li>${text}</li>`)}
      </ul>`
  }
  ${
    separated.length > 0 &&
    warningLine(
      tr`They will be two separate people, because the current data stays in the ${separated.length > 1 ? tr`files|in files` : tr`file|in a file`} ${fileNames(data, separated)}.`,
    )
  }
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
      tr`The screen will still show: ${hidden.join(', ')}, because that is what a file not included in this change says.`,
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
