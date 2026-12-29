// Sharing the tree: an address with the access to give, and the list of people. Every change goes to Google at once.
import { listAccess, revoke } from '../google/sharing.js';
import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { busy, showFailure, toast } from '../ui/feedback.js';
import { during } from '../ui/progress.js';
import { accessList } from './access-list.js';
import { carryOut, planInvites } from './invites.js';
import { letter } from './letter.js';
import { connectShareField, shareField } from './share-field.js';

const namesOf = (files) => files.map(({ name }) => name).join(', ');

const content = (entries, locked) =>
  html`<h2>
      Share the tree
      <help-tip
        >A change of access works at once. People see everything in the file, including addresses and dates of
        the living.</help-tip
      >
    </h2>
    <div data-public hidden></div>
    ${entries.length > 0 && shareField(entries)}
    ${locked.length > 0 && html`<p class="hint">Only the owner can share: ${namesOf(locked)}</p>`}
    <section class="access" data-people></section>
    <details>
      <summary>Text of the message</summary>
      <p class="hint">Google sends it to everyone you give access to.</p>
      <textarea name="message" rows="14" maxlength="1500" aria-label="Text of the message">
${letter()}</textarea>
    </details>`;

/** Link access cannot be turned on here, because a file opened that way cannot be chosen on Drive later. It can be turned off where someone did it on Google’s page. */
const publicNotice = ({ file, id }) =>
  html`<div class="warn">
    <span>Anyone with the link can open: ${file.name}</span>
    <button type="button" class="btn small" data-close-link="${file.id}" data-entry="${id}">Turn off</button>
  </div>`;

// ---- Questions ----
const confirmRevoke = (email, files) =>
  confirmDialog(tr`Remove access?`, tr`${email} will lose access to: ${namesOf(files)}.`, tr`Remove access`);

const confirmClosing = (file) =>
  confirmDialog(
    tr`Turn off link access?`,
    tr`Only people with access will open the file “${file.name}”.`,
    tr`Turn off`,
    { kind: 'primary' },
  );

export async function shareDialog({ store: { drive, ids, email: myEmail }, data }) {
  const files = [...data.files, ...data.hidden].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const shareable = files.filter((file) => file.canShare);
  /** Viewing is the safe start, and hidden files are given only on purpose. */
  const atStart = shareable.map((file) => ({ file, role: data.files.includes(file) ? 'reader' : '' }));
  const locked = files.filter((file) => !file.canShare);
  const el = dialog(content(atStart, locked), { className: 'wide' });
  const publicFiles = $('[data-public]', el);
  const message = $('[name=message]', el);
  const cardOf = (address) => {
    const p = data.byId.get(data.accounts.get(address));
    if (p)
      return {
        name: fullName(p),
        lacking: data.files.filter((_, i) => !p.sources.includes(i)),
      };
    return data.hidden.some(({ emails }) => emails.includes(address)) ? {} : null;
  };

  // ---- People ----
  const notified = new Set(); // one e-mail for each person is enough
  let access = []; // [{ file, access }] from Google
  const give = async (plan) => {
    const failed = await carryOut(drive, plan, message.value.trim() || letter(), notified);
    if (failed.length) throw new Error(tr`Failed: ${failed.join(' ')}`);
  };
  const people = accessList($('[data-people]', el), {
    files: shareable,
    cardOf,
    onCards: unique(shareable.flatMap(({ emails }) => emails)).filter((email) => email !== myEmail),
    onChange: async (email, entries, role) => {
      const lost = entries.map(({ file }) => file);
      if (!role && !(await confirmRevoke(email, lost))) return;
      try {
        await during(tr`Changing access…`, async () => {
          if (role) await give(entries.map(({ file, id }) => ({ file, email, role, id })));
          else for (const { file, id } of entries) await revoke(drive, file.id, id);
        });
        toast(role ? tr`Access changed.` : tr`Access removed.`);
      } catch (error) {
        showFailure(error);
      }
      await refresh();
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
    access = await Promise.all(shareable.map(readAccess));
    const open = access.flatMap(({ file, access: entries }) =>
      entries.filter((x) => x.anyone).map(({ id }) => ({ file, id })),
    );
    publicFiles.hidden = !open.length;
    put(publicFiles, open.map(publicNotice));
    people.show(access);
  };

  const loading = refresh();

  /** `roles`: a map from the id of a file to the role, '' for none. */
  const share = async (emails, roles) => {
    await loading;
    const plan = access.flatMap((entry) => {
      const role = roles.get(entry.file.id);
      return role
        ? planInvites(
            [entry],
            emails.map((email) => ({ email, role, isRaising: true })),
          )
        : [];
    });
    if (plan.length)
      try {
        await during(tr`Changing access…`, () => give(plan));
        toast(tr`Shared.`);
      } catch (error) {
        showFailure(error);
      } finally {
        await refresh();
      }
    people.open(emails);
  };
  if (shareable.length)
    connectShareField($('[data-share-field]', el), {
      onType: (text) => people.filter(text),
      onShare: share,
      openFirst() {
        const email = people.first();
        if (email) people.open([email]);
        return !!email;
      },
    });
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
  await loading;
}
