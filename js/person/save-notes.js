// Confirming a save: where the change goes, what it replaces and what will still not be visible.
import { FIELDS, FIELD_NAMES, equal, joinedCopies, valueOf } from '../data/fields.js';
import { IDENTITY, canBeSame, samePerson } from '../data/match.js';
import { numberOf } from '../data/tree-format.js';
import { linkEnds, linkKey } from '../family/links.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { shorten } from '../lib/text.js';
import { html } from '../ui/dom.js';
import { copiesOf, fileNames, notSavedText, warningLine } from './conflicts.js';
import { isUnsettled } from './draft.js';
import { keptValues } from './kept-values.js';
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
        ([field, value]) => value && !equal(value, valueOf(p, field)) && !equal(value, valueOf(next, field)),
      )
      .map(([field, value]) => `${data.files[file].name}: ${quotedField(field, value)}`),
  );
}

/** The tree will still show something else than the new data. */
function isHidden(next, patch, copies, isChosen, fields) {
  const after = joinedCopies(copies.map(({ file, copy }) => (isChosen(file) ? { ...copy, ...patch } : copy)));
  return fields.some((field) => !equal(valueOf(after, field), valueOf(next, field)));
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

/** A relative in this file and in one of the chosen ones also tells who the person is. */
const sharesRelative = ({ parentChild, partnerships, holders }, id, file, isChosen) =>
  [...parentChild, ...partnerships].some((link) => {
    const files = linkEnds(link).includes(id) ? holders.get(linkKey(link)) : [];
    return files.includes(file) && files.some(isChosen);
  });

/** Files that may only be viewed, where the person stays with other data than the new one, so the site will take them for someone else. */
function filesLeft(data, p, next, copies, isChosen, account) {
  const chosen = copies.find(({ file }) => isChosen(file));
  const email = account ?? (chosen && data.emailIn(p.id, chosen.file));
  const isRecognised = ({ file, copy }) =>
    canBeSame(next, copy) &&
    (account == null || samePerson(next, copy) || sharesRelative(data, p.id, file, isChosen));
  return copies
    .filter((entry) => !isChosen(entry.file) && !isRecognised(entry))
    .map(({ file }) => file)
    .filter((file) => !email || data.emailIn(p.id, file) !== email);
}

/** The view-only files that will differ in what is being changed. */
const filesDiffering = (data, p, next, copies, isChosen, fields, account) =>
  copies
    .filter(({ file }) => !isChosen(file) && !data.files[file].canEdit)
    .filter(
      ({ file, copy }) =>
        fields.some((field) => !equal(valueOf(copy, field), valueOf(next, field))) ||
        (account != null && data.emailIn(p.id, file) !== account),
    )
    .map(({ file }) => file);

/** The files that a change of the card turns into a home of someone else: their names, or '' when the person stays one. */
export function splitFrom({ data }, p, { patch, files, account }) {
  const isIdentity = account != null || IDENTITY.some((key) => key in patch);
  if (!isIdentity || data.files.length < 2) return '';
  const isChosen = (file) => files.includes(data.files[file].id);
  return fileNames(data, filesLeft(data, p, { ...p, ...patch }, copiesOf(data, p), isChosen, account));
}

/** `files`: IDs of the files to save in, `otherKinds`: view-only files that keep another kind of a relationship. */
export function saveNote({ data }, p, patch, files, account, otherKinds = []) {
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
  const differing = unique([
    ...filesDiffering(data, p, next, copies, isChosen, fields, account),
    ...otherKinds,
  ]);
  const left = fields.length || account != null ? filesLeft(data, p, next, copies, isChosen, account) : [];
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
      isHidden(next, patch, copies, isChosen, fields)
        ? tr`${notSavedText(data, differing)} The tree will still show what is there.`
        : notSavedText(data, differing),
    )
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
  const { id, link } = draft;
  const numbersIn = (file) => [id, link.id].map((x) => numberOf(data.copy(x, file).id));
  const unresolved = [...link.conflicts.keys()].filter((field) => isUnsettled(draft, field));
  const kept = unique(
    [...FIELD_NAMES, 'account'].flatMap((field) => keptValues(data, draft, field)).map(({ file }) => file),
  );
  return html`${link.sharedFiles.map(
    (file) =>
      html`<p>
        One entry (id ${Math.max(...numbersIn(file))}) will stay in file ${data.files[file].name}, with the
        parents, partners and children of both. The other one (id ${Math.min(...numbersIn(file))}) will be
        removed.
      </p>`,
  )}
  ${
    unresolved.length > 0 &&
    warningLine(
      tr`The files will still differ: ${unresolved.map((field) => LABELS[field].toLowerCase()).join(', ')}. You can settle this now or later.`,
    )
  }
  ${kept.length > 0 && warningLine(notSavedText(data, kept))}`;
}
