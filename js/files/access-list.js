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
    const { role } = files.find(({ file }) => file.id === from);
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
      ><small>${inOneLine(whose(card), isKnown && tr`more files`, beyondCard(card, ids))}</small></span
    >
    ${smallSwitch(`pending ${email}`, tr`They can`, ROLE_OPTIONS, role)}
    ${iconButton('trash', tr`Remove from the list`, html`data-drop="${email}"`, { label: tr`Remove from the list: ${email}` })}
  </div>`;

/** Someone from the tree who cannot open any of the files. */
const outsiderRow = (email, card) =>
  html`<div class="pending outsider">
    <span><b>${email}</b><small>${card?.name}</small></span>
    ${iconButton('plus', tr`Add to the list to share with`, html`data-invite="${email}"`, { label: tr`Add to the list to share with: ${email}` })}
  </div>`;

/** With the same `name` as the text of the invitation, so that only one of them is open at a time. */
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
 * `ticked()`: IDs of the files to share, `cardOf(email)`: { name, lacking } from the card with this address, if there is one, where `lacking` are the files without that person,
 * `onCards`: addresses on the cards of living people, `newRole()`: what the people being added can do.
 */
export function accessList(el, { onRole, onRemove, onPending, ticked, cardOf, onCards, newRole }) {
  let people = null; // until Google answers
  let pending = [];
  put(
    el,
    html`<div class="waiting" data-waiting hidden>
        <h3>To be sent<span data-waiting-count></span></h3>
        <div class="changes" data-waiting-list></div>
      </div>
      <h3>People with access<span data-count></span></h3>
      <label data-search hidden
        >Search by name or address<input name="find" type="search" autocomplete="off"
      /></label>
      <div class="changes" data-list></div>`,
  );
  const find = $('input', el);
  const list = $('[data-list]', el);
  const waiting = $('[data-waiting-list]', el);
  const rowOf = (email) => $$('[data-person]', list).find(({ dataset }) => dataset.person === email);
  const byEmail = (wanted) => people?.find(({ email }) => email === wanted);
  const isWaiting = ({ email }) => pending.some((x) => x.email === email);
  const outsiders = () => (people ? onCards.filter((email) => !byEmail(email)) : []);
  const isLong = () => (people?.length ?? 0) + outsiders().length > LONG;
  const isShown = (email) => !isLong() || matcher(find.value)(`${email} ${cardOf(email)?.name ?? ''}`);
  const peopleRows = () => {
    if (!people) return html`<p class="muted">Checking who has access…</p>`;
    const inside = people.filter(({ email }) => isShown(email));
    const outside = outsiders().filter((email) => isShown(email) && !isWaiting({ email }));
    if (find.value && !inside.length && !outside.length) return html`<p class="muted">No such person.</p>`;
    return html`${inside.map((person) => personRow(person, cardOf(person.email)))}
    ${
      outside.length > 0 &&
      html`<h3>${tr`In the tree, without access`} (${outside.length})</h3>
        ${outside.map((email) => outsiderRow(email, cardOf(email)))}`
    }`;
  };
  const drawWaiting = () => {
    $('[data-waiting]', el).hidden = !pending.length;
    $('[data-waiting-count]', el).textContent = ` (${pending.length})`;
    put(
      waiting,
      pending.map((person) => pendingRow(person, cardOf(person.email), ticked())),
    );
  };
  /** `toOpen`: whose files to show now, instead of those shown so far. */
  const draw = (toOpen = $('details[open]', list)?.dataset.person) => {
    $('[data-count]', el).textContent = people ? ` (${people.length})` : '';
    $('[data-search]', el).hidden = !isLong();
    drawWaiting();
    put(list, peopleRows());
    const row = toOpen && rowOf(toOpen);
    if (row) row.open = true; // closes the one open so far
  };
  const missing = () => withoutAccess(people ?? [], ticked()).map(({ email }) => email);
  /** Those who can already open every ticked file have nothing to wait for. */
  const setPending = (next, toOpen) => {
    const lacking = missing();
    pending = next.filter(({ email, isKnown }) => !isKnown || lacking.includes(email));
    draw(toOpen);
    onPending();
  };

  find.oninput = () => draw();
  /** The change goes on to the form, which reads the list again. */
  waiting.onchange = ({ target }) => {
    const { pending: added } = target.closest('[data-pending]').dataset;
    pending.find(({ email }) => email === added).role = target.value;
  };
  list.onchange = async ({ target }) => {
    const person = byEmail(target.closest('[data-person]').dataset.person);
    const entry = person.files.find(({ file }) => file.id === target.closest('[data-file]').dataset.file);
    await onRole(person, entry, target.value, target.closest('fieldset'));
    draw(); // when nothing changed after all, the previous access comes back
  };
  onButtons(list, {
    remove: (email, button) => onRemove(byEmail(email), button),
    invite: (email) => setPending([{ email, role: newRole(), isKnown: false }, ...pending]),
  });
  onButtons(waiting, {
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
      setPending([...added, ...others], settled[0]);
      const row = rowOf(settled[0]);
      if (row) row.scrollIntoView({ block: 'nearest' });
      else waiting.scrollTop = 0;
    },
    /** Everyone with access to the file `id` who lacks some of the ticked ones. */
    peopleOf: (id) => sameAsIn(people ?? [], id, ticked()).filter((person) => !isWaiting(person)),
    addPeopleOf(id) {
      setPending([...this.peopleOf(id), ...pending]);
      waiting.scrollTop = 0;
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
