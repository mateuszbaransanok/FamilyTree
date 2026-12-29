// People with access to the files of the tree and those just added: a part of the sharing window. A click on a person shows their files.
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { lower, matcher } from '../lib/text.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { smallSwitch } from '../ui/form.js';
import { iconButton } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { ACCESS_OPTIONS, ROLE_OPTIONS } from './roles.js';

const LONG = 8;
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

/** People who cannot open some of the files `ids` yet. */
const withoutAccess = (people, ids) =>
  people.filter(({ files }) => files.some(({ file, role }) => !role && ids.includes(file.id)));

/** Everyone with access to the file `from` who lacks some of the files `ids`, with what they can do in that file. */
export const sameAsIn = (people, from, ids) =>
  withoutAccess(people, ids).flatMap(({ email, files }) => {
    const role = files.find(({ file }) => file.id === from)?.role;
    return role ? [{ email, role: role === 'owner' ? 'writer' : role, isKnown: true }] : [];
  });

/** The files someone was given. The owner of a file has it anyway. */
const isGiven = ({ role }) => role && role !== 'owner';
const givenIds = (files) => files.filter(isGiven).map(({ file }) => file.id);

function aboutAccess(files) {
  const open = files.filter(({ role }) => role);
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

/** Someone who gets the invitation together with the others. `isKnown`: they already have access to another file. */
const pendingRow = ({ email, role, isKnown }, card, ids) =>
  html`<div class="pending" data-pending="${email}">
    <span
      ><b>${email}</b
      ><small
        >${inOneLine(whose(card), isKnown ? tr`more files, to be sent` : tr`to be sent`, beyondCard(card, ids))}</small
      ></span
    >
    ${smallSwitch(`pending ${email}`, tr`They can`, ROLE_OPTIONS, role)}
    ${iconButton('trash', tr`Remove from the list`, html`data-drop="${email}"`, { label: tr`Remove from the list: ${email}` })}
  </div>`;

const personRow = ({ email, files }, card, isOpen) =>
  html`<details class="change" data-person="${email}" ${isOpen && html`open`}>
    <summary>
      <span
        ><b>${email}</b
        ><small>${inOneLine(whose(card), aboutAccess(files), beyondCard(card, givenIds(files)))}</small></span
      >
    </summary>
    <div>
      <ul class="list">
        ${files.map((entry) => fileRow(email, entry, card))}
      </ul>
      ${
        files.some(isGiven) &&
        html`<button type="button" class="btn small danger" data-remove="${email}">
          ${icon('trash')}<span>Remove all access</span>
        </button>`
      }
    </div>
  </details>`;

/**
 * Fills `el`. `onRole(person, entry, role, control)`: someone chose another access to a file, '' for none,
 * `onRemove(person, button)`: to all of them, `onPending()`: the people to be sent have changed,
 * `ticked()`: IDs of the files to share, `cardOf(email)`: { name, lacking } from the card with this address, if there is one, where `lacking` are the files without that person.
 */
export function accessList(el, { onRole, onRemove, onPending, ticked, cardOf }) {
  let people = null; // until Google answers
  let pending = [];
  put(
    el,
    html`<h3>People with access<span data-count></span></h3>
      <label data-search hidden
        >Search by name or address<input name="find" type="search" autocomplete="off"
      /></label>
      <div class="changes" data-list></div>`,
  );
  const find = $('input', el);
  const list = $('[data-list]', el);
  const byEmail = (wanted) => people?.find(({ email }) => email === wanted);
  const isShown = ({ email }) =>
    people.length <= LONG || matcher(find.value)(`${email} ${cardOf(email)?.name ?? ''}`);
  const peopleRows = (open) => {
    if (!people) return html`<p class="muted">Checking who has access…</p>`;
    const rows = people
      .filter(isShown)
      .map((person) => personRow(person, cardOf(person.email), open.includes(person.email)));
    return rows.length || !people.length ? rows : html`<p class="muted">No such person.</p>`;
  };
  const draw = (alsoOpen = []) => {
    const open = $$('details[open]', list).map((row) => row.dataset.person);
    $('[data-count]', el).textContent = people ? ` (${people.length})` : '';
    $('[data-search]', el).hidden = !(people?.length > LONG);
    put(
      list,
      html`${pending.map((person) => pendingRow(person, cardOf(person.email), ticked()))}${peopleRows([...open, ...alsoOpen])}`,
    );
  };
  const missing = () => withoutAccess(people ?? [], ticked()).map(({ email }) => email);
  const isWaiting = ({ email }) => pending.some((x) => x.email === email);
  /** Those who can already open every ticked file have nothing to wait for. */
  const setPending = (next, alsoOpen) => {
    const lacking = missing();
    pending = next.filter(({ email, isKnown }) => !isKnown || lacking.includes(email));
    draw(alsoOpen);
    onPending();
  };

  find.oninput = () => draw();
  list.onchange = async ({ target }) => {
    const { pending: added } = target.closest('[data-pending]')?.dataset ?? {};
    if (added) {
      pending.find(({ email }) => email === added).role = target.value;
      return; // the change goes on to the form, which reads the list again
    }
    const person = byEmail(target.closest('[data-person]').dataset.person);
    const entry = person.files.find(({ file }) => file.id === target.closest('[data-file]').dataset.file);
    await onRole(person, entry, target.value, target.closest('fieldset'));
    draw(); // when nothing changed after all, the previous access comes back
  };
  onButtons(list, {
    remove: (email, button) => onRemove(byEmail(email), button),
    drop: (dropped) => setPending(pending.filter(({ email }) => email !== dropped)),
  });
  draw();

  return {
    pending: () => pending,
    /** Those who can open all the ticked files open on the list, because each of their files has its own switch there. */
    add(emails, role) {
      const lacking = missing();
      const settled = emails.filter((email) => byEmail(email) && !lacking.includes(email));
      const others = pending.filter(({ email }) => !emails.includes(email));
      const added = emails
        .filter((email) => !settled.includes(email))
        .map((email) => ({ email, role, isKnown: !!byEmail(email) }));
      if (settled.length) {
        find.value = '';
        toast(tr`Already on the list: ${settled.join(', ')}.`, 'note');
      }
      setPending([...added, ...others], settled);
      const row = $$('[data-person]', list).find(({ dataset }) => dataset.person === settled[0]);
      if (row) row.scrollIntoView({ block: 'nearest' });
      else list.scrollTop = 0;
    },
    /** Everyone with access to the file or an address on a card in it (`emails`) who lacks some of the ticked files. Those only on cards get `role`. */
    peopleOf({ id, emails }, role) {
      if (!people) return [];
      const known = sameAsIn(people, id, ticked()).filter((person) => !isWaiting(person));
      const isListed = (email) => known.some((person) => person.email === email);
      const onCards = unique(emails)
        .filter((email) => !isListed(email) && this.canAdd(email))
        .map((email) => ({ email, role, isKnown: !!byEmail(email) }));
      return [...known, ...onCards];
    },
    addPeopleOf(file, role) {
      setPending([...this.peopleOf(file, role), ...pending]);
      list.scrollTop = 0;
    },
    /** Whether it makes sense to suggest this address. */
    canAdd: (email) => !isWaiting({ email }) && (!byEmail(email) || missing().includes(email)),
    emails: () => (people ?? []).map(({ email }) => email),
    /** `access`: [{ file, access }]. Those who have been invited are no longer waiting. */
    show(access) {
      people = peopleWithAccess(access);
      setPending(pending.filter(({ email, isKnown }) => isKnown || !byEmail(email)));
    },
    /** Other files are ticked now. */
    update: () => setPending(pending),
  };
}
