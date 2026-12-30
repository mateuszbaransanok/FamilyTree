// People with access to the files of the tree, and addresses just typed, which have none yet: a part of the sharing window.
// A click on a person shows their files, each with its own switch.
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { lower, matcher } from '../lib/text.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { smallSwitch } from '../ui/form.js';
import { iconButton } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { ACCESS_OPTIONS } from './roles.js';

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
  return byOrder(people, () => '');
}

const isOwner = ({ files }) => files.some(({ role }) => role === 'owner');

/** Owners first, then people with a card by their name, then the others by address. `nameOf(email)`: from the card, '' without one. */
export function byOrder(people, nameOf) {
  const keyOf = (person) => {
    const name = nameOf(person.email);
    if (isOwner(person)) return [0, name];
    return [name ? 1 : 2, name];
  };
  const compare = (a, b) => {
    const [[groupA, nameA], [groupB, nameB]] = [keyOf(a), keyOf(b)];
    return groupA - groupB || nameA.localeCompare(nameB) || a.email.localeCompare(b.email);
  };
  return [...people].sort(compare);
}

/** The files someone was given. The owner of a file has it anyway. */
const isGiven = ({ role }) => role && role !== 'owner';
const givenIds = (files) => files.filter(isGiven).map(({ file }) => file.id);

function aboutAccess(files) {
  const open = files.filter(({ role }) => role);
  const roles = unique(open.map(({ role }) => ROLE_NAMES[role])).join(', ');
  return files.length > 1 ? [roles, tr`files: ${open.length} of ${files.length}`].join(' · ') : roles;
}

/** The files `ids` in which someone who has a card elsewhere is missing. */
export const filesWithoutCard = (card, ids) => (card?.lacking ?? []).filter(({ id }) => ids.includes(id));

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

/** Only their number, to stay in one line. Which files they are shows after a click on the person. */
const beyondCard = (card, ids) => {
  const count = filesWithoutCard(card, ids).length;
  return count > 0 && html`<span class="no-card">${tr`without a card: ${count}`}</span>`;
};

const inOneLine = (...parts) => parts.filter(Boolean).map((part, i) => html`${i > 0 && ' · '}${part}`);

/** Someone from the tree who cannot open any of the files. */
const outsiderRow = (email, card) =>
  html`<div class="pending outsider">
    <span><b>${email}</b><small>${card?.name}</small></span>
    ${iconButton('plus', tr`Give access`, html`data-invite="${email}"`, { label: tr`Give access: ${email}` })}
  </div>`;

/** `isNew`: an address just typed, which has no access yet, so that each of its files waits for a choice. */
const personRow = ({ email, files }, card, isNew) =>
  html`<details class="change" name="person" data-person="${email}">
    <summary>
      <span
        ><b>${email}</b
        ><small
          >${inOneLine(
            whose(card),
            isNew ? tr`choose what they can do in each file` : aboutAccess(files),
            beyondCard(card, givenIds(files)),
          )}</small
        ></span
      >
    </summary>
    <div>
      <ul class="list">
        ${files.map((entry) => fileRow(email, entry, card))}
      </ul>
      ${
        isNew
          ? html`<button type="button" class="btn small danger" data-drop="${email}">
              ${icon('trash')}<span>Remove from the list</span>
            </button>`
          : files.some(isGiven) &&
            html`<button type="button" class="btn small danger" data-remove="${email}">
              ${icon('trash')}<span>Remove all access</span>
            </button>`
      }
    </div>
  </details>`;

/**
 * Fills `el`. `onRole(person, entry, role, control)`: someone chose another access to a file, '' for none,
 * `onRemove(person, button)`: to all of them, `cardOf(email)`: { name, lacking } from the card with this address, if there is one,
 * where `lacking` are the files without that person, `onCards`: addresses on the cards of living people.
 */
export function accessList(el, { onRole, onRemove, cardOf, onCards }) {
  let people = null; // until Google answers
  let files = []; // the files Google described
  let added = []; // addresses added since the window opened, the latest first, also once they have access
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
  const rowOf = (email) => $$('[data-person]', list).find(({ dataset }) => dataset.person === email);
  const byEmail = (wanted) => people?.find(({ email }) => email === wanted);
  const newcomer = (email) => ({ email, files: files.map((file) => ({ file, id: '', role: '' })) });
  const personOf = (email) => byEmail(email) ?? newcomer(email);
  const outsiders = () =>
    people ? onCards.filter((email) => !byEmail(email) && !added.includes(email)) : [];
  const isLong = () => (people?.length ?? 0) + outsiders().length > LONG;
  const isShown = (email) => !isLong() || matcher(find.value)(`${email} ${cardOf(email)?.name ?? ''}`);
  const nameOf = (email) => cardOf(email)?.name ?? '';
  const waiting = () => added.filter((email) => !byEmail(email));
  /** Added since the window opened, in a frame above the others. */
  const freshRows = () =>
    added.length > 0 &&
    html`<div class="added">
      ${added.map((email) => personRow(personOf(email), cardOf(email), !byEmail(email)))}
    </div>`;
  const peopleRows = () => {
    if (!people) return html`<p class="muted">Checking who has access…</p>`;
    const inside = byOrder(
      people.filter(({ email }) => !added.includes(email) && isShown(email)),
      nameOf,
    );
    const outside = outsiders().filter(isShown);
    const fresh = freshRows();
    if (find.value && !inside.length && !outside.length)
      return html`${fresh}
        <p class="muted">No such person.</p>`;
    return html`${fresh}${inside.map((person) => personRow(person, cardOf(person.email)))}
    ${
      outside.length > 0 &&
      html`<h3>${tr`In the tree, without access`} (${outside.length})</h3>
        ${outside.map((email) => outsiderRow(email, cardOf(email)))}`
    }`;
  };
  /** `toOpen`: whose files to show now, instead of those shown so far. */
  const draw = (toOpen = $('details[open]', list)?.dataset.person) => {
    $('[data-count]', el).textContent = people ? ` (${people.length})` : '';
    $('[data-search]', el).hidden = !isLong();
    put(list, peopleRows());
    const row = toOpen && rowOf(toOpen);
    if (row) {
      row.open = true; // closes the one open so far
      row.scrollIntoView({ block: 'nearest' });
    }
  };
  /** Those who already have access open with their files. */
  const add = (emails) => {
    const known = emails.filter(byEmail);
    if (known.length) toast(tr`Already on the list: ${known.join(', ')}.`, 'note');
    const fresh = emails.filter((email) => !byEmail(email));
    added = [...fresh, ...added.filter((email) => !fresh.includes(email))];
    find.value = '';
    draw(fresh[0] ?? known[0]);
  };

  find.oninput = () => draw();
  list.onchange = async ({ target }) => {
    const person = personOf(target.closest('[data-person]').dataset.person);
    const entry = person.files.find(({ file }) => file.id === target.closest('[data-file]').dataset.file);
    await onRole(person, entry, target.value, target.closest('fieldset'));
    draw(); // when nothing changed after all, the previous access comes back
  };
  onButtons(list, {
    remove: (email, button) => onRemove(byEmail(email), button),
    invite: (email) => add([email]),
    drop: (dropped) => {
      added = added.filter((email) => email !== dropped);
      draw();
    },
  });
  draw();

  return {
    add,
    /** Addresses added that have no access yet. */
    waiting,
    /** Whether it makes sense to suggest this address. */
    canAdd: (email) => !added.includes(email),
    emails: () => (people ?? []).map(({ email }) => email),
    /** `access`: [{ file, access }]. Whoever got access is no longer new. */
    show(access) {
      files = access.map(({ file }) => file);
      people = peopleWithAccess(access);
      draw();
    },
  };
}
