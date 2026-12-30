// Sharing the tree: a typed address joins the list of people with access, where each file gets its own access, sent as soon as it is chosen.
import { listAccess, revoke } from '../google/sharing.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { isEmail, namesOfFiles } from '../lib/text.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, bold, html, onButtons, put } from '../ui/dom.js';
import { busy, showFailure, toast } from '../ui/feedback.js';
import { accessList } from './access-list.js';
import { carryOut, listFailures, typedEmails } from './invites.js';
import { letter } from './letter.js';
import { roleName } from './roles.js';
import { connectShareField, shareField } from './share-field.js';

const content = html`<h2>Share the tree</h2>
  <div data-public hidden></div>
  <form novalidate>
    <div class="add-person">
      <label for="share-email">Add a person</label>
      ${shareField}
    </div>
    <section class="access" data-people></section>
    <details class="invitation">
      <summary>Text of the invitation</summary>
      <textarea name="message" rows="10" maxlength="1500" aria-label="Text of the invitation"></textarea>
    </details>
  </form>`;

/** Link access cannot be turned on here, because a file opened that way cannot be chosen on Drive later. It can be turned off where someone did it on Google’s page. */
const publicNotice = ({ file, id }) =>
  html`<div class="warn">
    <span>Anyone with the link can open: ${file.name}</span>
    <button type="button" class="btn small" data-close-link="${file.id}" data-entry="${id}">Turn off</button>
  </div>`;

// ---- Questions before every change ----
/** `isNew`: the person gets the first file of the tree now. */
const confirmRole = (email, file, role, isNew) =>
  confirmDialog(
    isNew ? tr`Share the tree?` : tr`Change access?`,
    html`<p>${bold(email)} will have access to the file ${bold(file.name)}: ${roleName(role)}.</p>
      ${
        isNew &&
        html`<p class="muted">
          They will see everything in it, including addresses and dates of living people.
        </p>`
      }`,
    isNew ? tr`Share` : tr`Yes, change`,
    { kind: 'primary' },
  );

const confirmRevoke = (email, files) =>
  confirmDialog(
    tr`Remove access?`,
    html`<p>${bold(email)} will lose access to: ${bold(namesOfFiles(files))}.</p>`,
    tr`Remove access`,
  );

/** Someone added to the list gets an invitation only once a file is chosen for them. */
const confirmLeaving = (emails) =>
  confirmDialog(
    tr`Close without sharing?`,
    html`<p>
      Not invited yet: ${emails.map((email, i) => html`${i > 0 && ', '}${bold(email)}`)}. To invite them,
      choose the access to a file next to each one.
    </p>`,
    tr`Close`,
    { back: tr`Back to sharing`, kind: 'primary' },
  );

const confirmClosing = (file) =>
  confirmDialog(
    tr`Turn off link access?`,
    html`<p>Only people with access will open the file ${bold(file.name)}.</p>`,
    tr`Turn off`,
    { kind: 'primary' },
  );

export async function shareDialog({ store: { drive, ids }, data }) {
  const files = [...data.files, ...data.hidden].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const filesOf = (p) => p.sources.map((i) => data.files[i]);
  const shareable = files.filter((file) => file.canShare);
  // Every choice is sent at once, so only someone added without access to any file would be lost.
  const el = dialog(content, {
    className: 'wide share',
    isUnsaved: () => people.waiting().length > 0,
    askToLeave: () => confirmLeaving(people.waiting()),
  });
  const form = $('form', el);
  const publicFiles = $('[data-public]', el);
  const { email: field, message } = form.elements;
  /** The text follows the last choice until someone writes their own. */
  let suggested = (message.value = letter(shareable, ['writer']));
  const textFor = (file, role) => {
    if (message.value.trim() && message.value !== suggested) return message.value;
    suggested = message.value = letter([file], [role]);
    return suggested;
  };
  const nameOf = (id) => (id ? fullName(data.byId.get(id)) : '');
  const cardOf = (address) => {
    const p = data.byId.get(data.accounts.get(address));
    if (p) return { name: fullName(p), lacking: data.files.filter((file) => !filesOf(p).includes(file)) };
    return data.hidden.some(({ emails }) => emails.includes(address)) ? {} : null;
  };

  // ---- People ----
  const send = async (plan, text) => {
    const failed = await carryOut(drive, plan, text);
    if (failed.length) throw new Error(tr`Failed: ${listFailures(failed)}`);
  };
  const onCards = unique(shareable.flatMap(({ emails }) => emails)); // not from files of others: see isOwnAddress
  const people = accessList($('[data-people]', el), {
    cardOf,
    onCards,
    onRole: async (person, { file, id }, role, control) => {
      const isNew = !person.files.some((entry) => entry.role);
      const text = role && textFor(file, role);
      const isSure = await (role
        ? confirmRole(person.email, file, role, isNew)
        : confirmRevoke(person.email, [file]));
      if (!isSure) return;
      await busy(control, async () => {
        if (role) await send([{ file, email: person.email, role, id }], text);
        else await revoke(drive, file.id, id);
        toast(isNew ? tr`Shared.` : tr`Access changed.`);
        await refresh();
      });
    },
    onRemove: async (person, button) => {
      const entries = person.files.filter(({ role }) => role && role !== 'owner');
      const lost = entries.map(({ file }) => file);
      if (!(await confirmRevoke(person.email, lost))) return;
      await busy(button, async () => {
        try {
          for (const { file, id } of entries) await revoke(drive, file.id, id);
          toast(tr`Access removed.`);
        } finally {
          await refresh();
        }
      });
    },
  });

  /** One file that Google does not describe must not hide the people of the others. */
  const readAccess = async (file) => {
    try {
      return { file, access: await listAccess(drive, file.id) };
    } catch (error) {
      showFailure(error);
      return { file, access: [] };
    }
  };
  const refresh = async () => {
    const list = await Promise.all(shareable.map(readAccess));
    const open = list.flatMap(({ file, access }) =>
      access.filter((x) => x.anyone).map(({ id }) => ({ file, id })),
    );
    publicFiles.hidden = !open.length;
    put(publicFiles, open.map(publicNotice));
    people.show(list);
  };

  // ---- New people ----
  /** On a phone losing the focus hides the keyboard, so that the list of people shows. */
  const addPeople = (emails) => {
    field.value = '';
    people.add(emails);
    field.blur();
  };
  /** Enter adds only addresses. A name or anything else stays in the field, to choose from the list. */
  const addTyped = () => {
    const emails = typedEmails(field.value);
    if (emails.length && emails.every(isEmail)) addPeople(emails);
  };
  connectShareField($('[data-share-field]', form), {
    contacts: () =>
      unique([...onCards, ...people.emails()])
        .filter((address) => people.canAdd(address))
        .map((address) => ({ email: address, name: nameOf(data.accounts.get(address)) })),
    onPick: ({ email }) => addPeople([email]),
  });
  // On the field itself, before its list, which would close on Enter.
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    addTyped();
  });
  form.onsubmit = (event) => event.preventDefault();

  onButtons(publicFiles, {
    closeLink: async (fileId, button) => {
      const file = shareable.find(({ id }) => id === fileId);
      if (!(await confirmClosing(file))) return;
      await busy(button, async () => {
        await revoke(drive, fileId, button.dataset.entry);
        toast(tr`Only people with access can now open the file.`);
        await refresh();
      });
    },
  });
  await refresh();
}
