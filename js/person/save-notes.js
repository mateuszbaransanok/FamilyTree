// Confirming a save: where the change goes, what it replaces and what will still not be visible.
import { FIELDS, FIELD_NAMES, equal, shownValue, valueOf } from '../data/fields.js';
import { IDENTITY, canBeSame, samePerson } from '../data/match.js';
import { numberOf } from '../data/tree-format.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { shorten } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { copiesOf, fileNames, warningLine } from './conflicts.js';
import { LABELS, showValue } from './labels.js';

// ---- List of changes ----
// The new value stands out, the one it replaces is crossed out below it. A value given for the first time has nothing below.
const newValue = (value) => (value ? html`<b>${shorten(value)}</b>` : html`<i>empty</i>`);
const changeLine = ({ text, sign = '', label, from, to }) =>
  text
    ? html`<li class="${sign}">${text}</li>`
    : html`<li>
        <small>${label}</small>
        <span>${newValue(to)}${from && html`<s class="old">${shorten(from)}</s>`}</span>
      </li>`;

export const changeList = (lines) =>
  html`<ul class="list diff">
    ${lines.map(changeLine)}
  </ul>`;

// ---- Effects of saving ----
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

function hiddenChanges(next, patch, copies, isChosen, fields) {
  const after = copies.map(({ file, copy }) => (isChosen(file) ? { ...copy, ...patch } : copy));
  return fields
    .map((field) => [field, shownValue(after, field)])
    .filter(([field, value]) => !equal(field, value, valueOf(next, field)))
    .map(([field, value]) => quotedField(field, value));
}

/** People the site will start to join with this one, because the data it recognises people by has changed. */
function peopleJoined(data, p, patch, isChosen, account) {
  if (!account && !IDENTITY.some((key) => key in patch)) return [];
  const card = { ...p, ...patch };
  const hasEmail = (q) => !!account && q.sources.some((file) => data.emailIn(q.id, file) === account);
  return data.people
    .filter((q) => q.id !== p.id && !q.sources.some(isChosen))
    .map((q) => ({ person: q, byEmail: hasEmail(q) }))
    .filter(({ person, byEmail }) => byEmail || samePerson(card, person));
}

/** Files that may only be viewed, where the person stays with other data than the new one, so the site will take them for someone else. */
function filesLeft(data, p, next, copies, isChosen, account) {
  const chosen = copies.find(({ file }) => isChosen(file));
  const email = account ?? (chosen && data.emailIn(p.id, chosen.file));
  return copies
    .filter(({ file, copy }) => !isChosen(file) && !canBeSame(next, copy))
    .map(({ file }) => file)
    .filter((file) => !email || data.emailIn(p.id, file) !== email);
}

/** The view-only files that will differ in what is being changed. */
const filesDiffering = (data, next, copies, isChosen, fields) =>
  copies
    .filter(({ file }) => !isChosen(file) && !data.files[file].canEdit)
    .filter(({ copy }) => fields.some((field) => !equal(field, valueOf(copy, field), valueOf(next, field))))
    .map(({ file }) => file);

/** `files`: IDs of the files to save in. */
export function saveNote({ data }, p, patch, files, account) {
  if (data.files.length < 2) return '';
  const next = { ...p, ...patch };
  const isChosen = (file) => files.includes(data.files[file].id);
  const fields = FIELD_NAMES.filter((field) => FIELDS[field].some((key) => key in patch));
  const copies = copiesOf(data, p);
  const replaced = replacedValues(
    data,
    p,
    next,
    copies.filter(({ file }) => isChosen(file)),
    fields,
  );
  const hidden = hiddenChanges(next, patch, copies, isChosen, fields);
  const differing = filesDiffering(data, next, copies, isChosen, fields);
  const left = fields.length ? filesLeft(data, p, next, copies, isChosen, account) : [];
  return html`${
    replaced.length > 0 &&
    html`<p><b>It will also replace other data:</b></p>
      <ul class="plain">
        ${replaced.map((text) => html`<li>${text}</li>`)}
      </ul>`
  }
  ${peopleJoined(data, p, patch, isChosen, account).map(
    ({ person, byEmail }) =>
      html`<p>
        Will be joined with the person who has ${byEmail ? tr`the same e-mail address` : tr`the same data`}:
        <b>${nameWithYears(person)}</b> (${fileNames(data, person.sources)}).
      </p>`,
  )}
  ${
    left.length > 0 &&
    warningLine(
      tr`They will be two separate people, because the current data stays in a file you can only view: ${fileNames(data, left)}.`,
    )
  }
  ${
    !left.length &&
    differing.length > 0 &&
    warningLine(
      tr`This will not be saved in: ${fileNames(data, differing)}. You have no rights to change it.`,
    )
  }
  ${
    !left.length &&
    hidden.length > 0 &&
    warningLine(tr`The tree will still show: ${hidden.join(', ')}, because a file you can only view says so.`)
  }`;
}

/** Names of the files being saved. With a single open file there is nothing to say. */
export const savedIn = (data, files) =>
  data.files.length > 1 &&
  data.files
    .filter(({ id }) => files.includes(id))
    .map(({ name }) => name)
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
