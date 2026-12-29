// Sharing the tree: choose the files, gather the new people on the list and send. The same list has everyone with access.
import { listAccess, revoke } from '../google/sharing.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { isEmail } from '../lib/text.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { busy, showFailure, toast } from '../ui/feedback.js';
import { smallSwitch } from '../ui/form.js';
import { accessList } from './access-list.js';
import { carryOut, emailsIn, planInvites } from './invites.js';
import { letter } from './letter.js';
import { ROLE_OPTIONS, roleName } from './roles.js';
import { connectShareField, fileNamed, shareField } from './share-field.js';

const namesOf = (files) => files.map(({ name }) => name).join(', ');

const fileCheck = ({ id, name, canShare }, isTicked) =>
  html`<label class="check"
    ><input
      type="checkbox"
      name="file"
      value="${id}"
      ${canShare && isTicked && html`checked`}
      ${!canShare && html`disabled`}
    /><span>${name}${!canShare && html`<small>Only its owner can share it</small>`}</span></label
  >`;

const content = (files, ticked) =>
  html`<h2>Share the tree</h2>
    <div data-public hidden></div>
    <form novalidate>
      <div class="add-person">
        <label for="share-email">Add people</label>
        ${smallSwitch('role', tr`They can`, ROLE_OPTIONS, 'writer')} ${shareField}
      </div>
      <details class="file-choice">
        <summary>
          <span>Files: <b data-shared-files></b></span>
        </summary>
        <div>${files.map((file) => fileCheck(file, ticked.includes(file.id)))}</div>
      </details>
      <section class="access" data-people></section>
      <details name="sharing">
        <summary>Text of the invitation</summary>
        <textarea name="message" rows="16" maxlength="1500" aria-label="Text of the invitation"></textarea>
      </details>
      <div class="actions">
        <button class="btn primary" data-send>Share</button>
      </div>
    </form>`;

/** Link access cannot be turned on here, because a file opened that way cannot be chosen on Drive later. It can be turned off where someone did it on Google’s page. */
const publicNotice = ({ file, id }) =>
  html`<div class="warn">
    <span>Anyone with the link can open: ${file.name}</span>
    <button type="button" class="btn small" data-close-link="${file.id}" data-entry="${id}">Turn off</button>
  </div>`;

// ---- Questions before every change ----
const confirmRole = (email, file, role) =>
  confirmDialog(
    tr`Change access?`,
    tr`${email} will have access to the file “${file.name}”: ${roleName(role)}.`,
    tr`Yes, change`,
    { kind: 'primary' },
  );

const confirmRevoke = (email, files) =>
  confirmDialog(tr`Remove access?`, tr`${email} will lose access to: ${namesOf(files)}.`, tr`Remove access`);

const confirmClosing = (file) =>
  confirmDialog(
    tr`Turn off link access?`,
    tr`Only people with access will open the file “${file.name}”.`,
    tr`Turn off`,
    { kind: 'primary' },
  );

const confirmSending = (people, files) =>
  confirmDialog(
    tr`Share the tree?`,
    html`<ul class="plain">
        ${people.map(({ email, role }) => html`<li><b>${email}</b> – ${roleName(role)}</li>`)}
      </ul>
      <p>${tr`Files: ${namesOf(files)}`}</p>
      <p class="muted">They will see everything in it, including addresses and dates of living people.</p>`,
    tr`Share`,
    { kind: 'primary' },
  );

/** The files with the eye on are ticked at the start. `email`: whom to share with, `owner`: whose address it is, because their address may not be saved on the card yet. Then only the files they are in are ticked. */
export async function shareDialog({ store: { drive, ids }, data }, { email = '', owner = null } = {}) {
  const files = [...data.files, ...data.hidden].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const filesOf = (p) => p.sources.map((i) => data.files[i]);
  const atStart = (owner ? filesOf(owner) : data.files).map(({ id }) => id);
  const shareable = files.filter((file) => file.canShare);
  const el = dialog(content(files, atStart), { className: 'wide' });
  const form = $('form', el);
  const publicFiles = $('[data-public]', el);
  const { email: field, message, role: newRole } = form.elements;
  const nameOf = (id) => (id ? fullName(data.byId.get(id)) : '');
  const cardOf = (address) => {
    const id = data.accounts.get(address);
    const p = id ? data.byId.get(id) : address === email && owner;
    if (p) return { name: fullName(p), lacking: data.files.filter((file) => !filesOf(p).includes(file)) };
    return data.hidden.some(({ emails }) => emails.includes(address)) ? {} : null;
  };
  const ticked = () => {
    const chosen = $$('[name=file]:checked', form).map((box) => box.value);
    return shareable.filter(({ id }) => chosen.includes(id));
  };

  // ---- People ----
  const send = async (plan, text) => {
    const failed = await carryOut(drive, plan, text);
    if (failed.length) throw new Error(tr`Failed: ${failed.join(' ')}`);
  };
  const people = accessList($('[data-people]', el), {
    ticked: () => ticked().map(({ id }) => id),
    cardOf,
    onCards: unique(shareable.flatMap(({ emails }) => emails)),
    newRole: () => newRole.value,
    onPending: () => drawForm(),
    onRole: async (person, { file, id }, role, control) => {
      const isSure = await (role
        ? confirmRole(person.email, file, role)
        : confirmRevoke(person.email, [file]));
      if (!isSure) return;
      await busy(control, async () => {
        if (role) await send([{ file, email: person.email, role, id }], letter([file], [role]));
        else await revoke(drive, file.id, id);
        toast(tr`Access changed.`);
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
  let suggested = '';
  /** There has to be a file and someone to share it with. */
  const drawSend = () => {
    const isAnyone = people.pending().length > 0 || !!field.value.trim();
    $('[data-send]', form).disabled = !ticked().length || !isAnyone;
  };
  /** The letter follows the choices until someone writes their own text. */
  function drawForm() {
    const pending = people.pending();
    const count = pending.length;
    drawSend();
    $('[data-send]', form).textContent = tr`Share` + (count ? ` (${count})` : '');
    if (!ticked().length || (message.value.trim() && message.value !== suggested)) return;
    const roles = count ? pending.map(({ role }) => role) : [newRole.value];
    suggested = message.value = letter(ticked(), roles);
  }
  const addFile = ({ id, name }) => {
    if (people.peopleOf(id).length) people.addPeopleOf(id);
    else
      toast(
        tr`Everyone from “${name}” already has access to the ticked files or is waiting on the list.`,
        'note',
      );
  };
  /** Returns false when something typed is neither a file nor an address. */
  const addTyped = () => {
    const file = fileNamed(shareable, field.value);
    if (file) {
      field.value = '';
      addFile(file);
      return true;
    }
    const emails = emailsIn(field.value);
    const wrong = emails.find((x) => !isEmail(x));
    if (wrong) {
      toast(tr`“${wrong}” does not look like an e-mail address.`, 'bad');
      return false;
    }
    field.value = '';
    people.add(emails, newRole.value);
    return true;
  };
  connectShareField($('[data-share-field]', form), {
    sources: () => ({
      files: shareable
        .map(({ id, name }) => ({ id, name, count: people.peopleOf(id).length }))
        .filter(({ count }) => count),
      contacts: unique([...data.accounts.keys(), ...people.emails()])
        .filter((address) => people.canAdd(address))
        .map((address) => ({ email: address, name: nameOf(data.accounts.get(address)) })),
    }),
    onPick: (hint) => {
      if (hint.id) addFile(hint);
      else people.add([hint.email], newRole.value);
      drawSend();
    },
  });
  field.addEventListener('input', drawSend);
  const drawFiles = () => {
    $('[data-shared-files]', form).textContent = namesOf(ticked()) || tr`choose a file`;
  };
  form.onchange = ({ target }) => {
    if (target.name !== 'file') return drawForm();
    drawFiles();
    return people.update();
  };
  form.onkeydown = (event) => {
    const isTyping = event.target.matches('input:not([type=radio], [type=checkbox])');
    if (event.key !== 'Enter' || event.isComposing || !isTyping) return;
    event.preventDefault(); // Enter only puts the person on the list
    if (event.target === field) addTyped();
    drawSend();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!addTyped()) return;
    const pending = people.pending();
    const chosen = ticked();
    if (!pending.length) {
      drawSend();
      toast(tr`Add someone’s address first.`, 'note');
      return;
    }
    if (!(await confirmSending(pending, chosen))) return;
    await busy(event.submitter, async () => {
      try {
        const list = await Promise.all(
          chosen.map(async (file) => ({ file, access: await listAccess(drive, file.id) })),
        );
        await send(planInvites(list, pending), message.value);
        toast(tr`Shared.`);
      } finally {
        await refresh();
      }
    });
    drawSend(); // `busy` has turned the button on
  };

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
  drawFiles();
  $('.file-choice', form).open = !ticked().length;
  drawForm();
  await refresh();
  if (email) people.add([email], newRole.value);
}
