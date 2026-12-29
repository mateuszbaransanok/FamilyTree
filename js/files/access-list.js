// People with access to the files of the tree and those without it: a part of the sharing window. A click on a person shows their files, each with a switch that works at once.
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { lower } from '../lib/text.js';
import { emailsIn } from './invites.js';
import { $, $$, html, put } from '../ui/dom.js';
import { smallSwitch } from '../ui/form.js';
import { ACCESS_OPTIONS } from './roles.js';

const ROLE_NAMES = { ...Object.fromEntries(ACCESS_OPTIONS), owner: tr`Owner` };

/** `list`: [{ file, access }]. Returns [{ email, files: [{ file, id, role }] }] with every file, also those the person cannot open. Owners first, then by address. */
export function peopleWithAccess(list) {
  const entryOf = (access, email) => access.find((x) => !x.anyone && lower(x.email) === email);
  const emails = unique(list.flatMap(({ access }) => access.map((x) => lower(x.email)))).filter(Boolean);
  const people = emails.map((email) => ({
    email,
    files: list.map(({ file, access }) => {
      const { id = '', role = '' } = entryOf(access, email) || {};
      return { file, id, role };
    }),
  }));
  const isOwner = ({ files }) => files.some(({ role }) => role === 'owner');
  return people.sort((a, b) => isOwner(b) - isOwner(a) || a.email.localeCompare(b.email));
}

/** The files someone was given. The owner of a file has it anyway. */
const isGiven = ({ role }) => role && role !== 'owner';
const givenIds = (files) => files.filter(isGiven).map(({ file }) => file.id);

function aboutAccess(files) {
  const open = files.filter(({ role }) => role);
  if (!open.length) return ROLE_NAMES[''];
  const roles = unique(open.map(({ role }) => ROLE_NAMES[role])).join(', ');
  return files.length > 1 ? [roles, tr`files: ${open.length} of ${files.length}`].join(' · ') : roles;
}

const fileRow = (email, { file, role }, card) =>
  html`<li data-file="${file.id}">
    <div>
      ${file.name}${
        isGiven({ role }) &&
        filesWithoutCard(card, [file.id]).length > 0 &&
        html`<small class="no-card">No card in this file</small>`
      }
    </div>
    ${
      role === 'owner'
        ? html`<span class="muted">${ROLE_NAMES.owner}</span>`
        : smallSwitch(`role ${email} ${file.id}`, file.name, ACCESS_OPTIONS, role)
    }
  </li>`;

/** All the files at once. With different access to them nothing is chosen. */
function everyFileRow(email, files) {
  const others = files.filter(({ role }) => role !== 'owner');
  if (others.length < 2) return '';
  const roles = unique(others.map(({ role }) => role));
  return html`<li data-file="">
    <div><b>All files</b></div>
    ${smallSwitch(`role ${email}`, tr`All files`, ACCESS_OPTIONS, roles.length === 1 ? roles[0] : null)}
  </li>`;
}

/** Switches for the files of one person, or with '' for those to be given. `entries`: [{ file, role }]. */
export const accessRows = (email, entries, card) =>
  html`${everyFileRow(email, entries)} ${entries.map((entry) => fileRow(email, entry, card))}`;

/** Whose address it is. `card`: { name, lacking } from the card with this address, without a name when it is in a hidden file, or nothing. */
const whose = (card) =>
  card ? card.name : html`<span class="no-card">${tr`no card with this address`}</span>`;

/** The files `ids` in which someone who has a card elsewhere is missing. */
export const filesWithoutCard = (card, ids) => (card?.lacking ?? []).filter(({ id }) => ids.includes(id));

/** Only their number, to stay in one line. Which files they are shows after a click on the person. */
const beyondCard = (card, ids) => {
  const count = filesWithoutCard(card, ids).length;
  return count > 0 && html`<span class="no-card">${tr`without a card: ${count}`}</span>`;
};

const inOneLine = (...parts) => parts.filter(Boolean).map((part, i) => html`${i > 0 && ' · '}${part}`);

const personRow = ({ email, files }, card) =>
  html`<details class="change" name="sharing" data-person="${email}">
    <summary>
      <span
        ><b>${email}</b
        ><small>${inOneLine(whose(card), aboutAccess(files), beyondCard(card, givenIds(files)))}</small></span
      >
    </summary>
    <div>
      <ul class="list">
        ${accessRows(email, files, card)}
      </ul>
    </div>
  </details>`;

/**
 * Fills `el`. `files`: those that can be shared, `onChange(email, entries, role)`: someone chose another access to these
 * files, '' for none, `cardOf(email)`: { name, lacking } from the card with this address, if there is one, where `lacking`
 * are the files without that person, `onCards`: addresses on the cards of living people.
 */
export function accessList(el, { files, onChange, cardOf, onCards }) {
  let people = null; // until Google answers
  let added = []; // the addresses typed in, the last one first
  let opened = '';
  let typed = []; // only addresses with one of these texts are shown
  put(
    el,
    html`<h3>People with access<span data-count></span></h3>
      <div class="changes" data-list></div>`,
  );
  const list = $('[data-list]', el);
  const rowOf = (email) => $$('[data-person]', list).find(({ dataset }) => dataset.person === email);
  const byEmail = (wanted) => people?.find(({ email }) => email === wanted);
  const nobody = (email) => ({ email, files: files.map((file) => ({ file, id: '', role: '' })) });
  const fits = (email) => !typed.length || typed.some((text) => email.includes(text));
  const outside = () =>
    unique([...added, ...onCards])
      .filter((email) => !byEmail(email) && fits(email))
      .map(nobody);
  const rows = () => {
    if (!people) return html`<p class="muted">Checking who has access…</p>`;
    const row = (person) => personRow(person, cardOf(person.email));
    const inside = people.filter(({ email }) => fits(email));
    const others = outside();
    if (!inside.length && !others.length)
      return html`<p class="muted">
        This address is not on the list. Type all of it and press Enter to share the files.
      </p>`;
    return html`${inside.map(row)}
    ${others.length > 0 && html`<h3>${tr`Without access`} (${others.length})</h3>`} ${others.map(row)}`;
  };
  const draw = () => {
    $('[data-count]', el).textContent = people
      ? ` (${people.filter(({ email }) => fits(email)).length})`
      : '';
    put(list, rows());
    const row = opened && rowOf(opened);
    if (!row) return;
    row.open = true;
    row.scrollIntoView({ block: 'nearest' });
  };

  list.addEventListener(
    'toggle',
    ({ target }) => {
      const { person } = target.dataset;
      if (target.open) opened = person;
      else if (opened === person) opened = '';
    },
    true, // it does not bubble
  );
  list.onchange = async ({ target }) => {
    const { person: email } = target.closest('[data-person]').dataset;
    const { file: chosen } = target.closest('[data-file]').dataset;
    const person = byEmail(email) ?? nobody(email);
    const entries = person.files.filter(
      ({ file, role }) => role !== 'owner' && role !== target.value && (!chosen || file.id === chosen),
    );
    if (!added.includes(email)) added = [email, ...added]; // stays in sight also without access
    opened = email;
    if (entries.length) await onChange(email, entries, target.value);
    draw(); // when nothing changed after all, the previous access comes back
  };
  draw();

  return {
    /** Shows the files of the first of them. Those not on the list yet are added to it. */
    open(emails) {
      added = unique([...emails.filter((email) => !byEmail(email)), ...added]);
      [opened] = emails;
      typed = [];
      draw();
      const row = rowOf(opened);
      if (!row) return;
      row.scrollIntoView({ block: 'start' }); // on a phone the files of this person would stay below the screen
      $('summary', row).focus({ preventScroll: true });
    },
    /** Shows only the addresses with this text. */
    filter(text) {
      typed = emailsIn(text);
      opened = '';
      draw();
    },
    /** The first address on the filtered list. */
    first: () => $('[data-person]', list)?.dataset.person,
    /** `access`: [{ file, access }] */
    show(access) {
      people = peopleWithAccess(access);
      draw();
    },
  };
}
