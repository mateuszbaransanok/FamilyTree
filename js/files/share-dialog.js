import { changeRole, invite, listAccess, revoke, setLinkAccess } from '../google/sharing.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { isEmail } from '../lib/text.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';
import { accessList } from './access-list.js';
import { showRequests } from './access-requests.js';
import { copyLinkDialog } from './copy-link-dialog.js';
import { fileChecks, tickedIds } from './file-checks.js';
import { invitation } from './links.js';
import { ROLE_OPTIONS } from './roles.js';

/** Editing by link is no longer offered, because nobody would know who changes the tree. It shows only where it is already on. */
const linkOptions = (current) => [
  ['', tr`Nothing, only invited people`],
  ...ROLE_OPTIONS.filter(([role]) => role === 'reader' || role === current),
];

const content = (file, others) =>
  html`<h2>Share: ${file.name}</h2>
    <p class="muted">
      Anyone with access sees everything in this file, including addresses and dates of living people.
    </p>
    <div data-requests></div>
    <label>What anyone with the link can do<select data-anyone></select></label>
    <form>
      <h3>Invite</h3>
      <label
        >Google account addresses<input
          name="email"
          required
          autocomplete="off"
          placeholder="one or more, separated by commas"
      /></label>
      <label
        >They can<select name="role">
          ${selectOptions(ROLE_OPTIONS)}
        </select></label
      >
      ${others.length > 0 && fileChecks(tr`Together with files`, others)}
      <p class="hint">Google will e-mail these addresses a link to the tree.</p>
      <div class="actions">
        <button type="button" class="btn" data-link>Copy link</button>
        <button class="btn primary">Invite</button>
      </div>
    </form>
    <section class="access" data-people></section>`;

const confirmLinkAccess = (file) =>
  confirmDialog(
    tr`Turn on link access?`,
    tr`Anyone who gets the link can see everything in the file “${file.name}”, including data about living people. The link can be passed on.`,
    tr`Turn on access`,
    { kind: 'primary' },
  );

const confirmRevoke = (email, hasLinkAccess) =>
  confirmDialog(
    tr`Remove access?`,
    tr`${email} will no longer be on the list of people with access to this file.${hasLinkAccess ? tr` They can still open it through the link while link access is on.` : ''}`,
    tr`Remove access`,
  );

/** Returns descriptions of the invitations that failed. */
async function inviteAll(drive, files, emails, role) {
  const message = invitation(files.map((f) => f.id));
  const failed = [];
  for (const file of files)
    for (const email of emails)
      try {
        await invite(drive, file.id, email, role, message);
      } catch (error) {
        console.warn(error);
        failed.push(`${email} (${file.name}): ${error.message}`);
      }
  return failed;
}

export async function shareDialog({ store: { drive }, data }, file) {
  const others = data.files.filter((f) => f.id !== file.id && f.canShare);
  const el = dialog(content(file, others), { className: 'wide' });
  const linkSelect = $('[data-anyone]', el);
  let linkRole = '';
  const changeAccess = async ({ id, email }, role, select) => {
    if (!role && !(await confirmRevoke(email, !!linkRole))) return;
    await busy(select, async () => {
      if (role) await changeRole(drive, file.id, id, role);
      else await revoke(drive, file.id, id);
      const canStillEdit = role === 'reader' && linkRole === 'writer';
      toast(
        canStillEdit
          ? tr`Access changed, but everyone with the link can still edit this file.`
          : tr`Access changed.`,
        canStillEdit ? 'note' : 'done',
      );
      await refresh();
    });
  };
  const showPeople = accessList($('[data-people]', el), changeAccess);
  const chosenFiles = () => {
    const ids = tickedIds(el);
    return [file, ...others.filter((f) => ids.includes(f.id))];
  };
  const refresh = async () => {
    const access = await listAccess(drive, file.id);
    linkRole = access.find((x) => x.anyone)?.role || '';
    put(linkSelect, selectOptions(linkOptions(linkRole), linkRole));
    showPeople(access.filter((x) => !x.anyone));
  };

  linkSelect.onchange = async () => {
    const role = linkSelect.value;
    if (role && !linkRole && !(await confirmLinkAccess(file))) {
      linkSelect.value = linkRole;
      return;
    }
    await busy(linkSelect, async () => {
      await setLinkAccess(drive, file.id, role);
      toast(
        role
          ? tr`Anyone with the link can now open the file.`
          : tr`Only invited people can now open the file.`,
      );
    });
    await busy(linkSelect, refresh);
  };
  onButtons(el, {
    link: () => copyLinkDialog(data.files, [file.id]),
  });
  $('form', el).onsubmit = (event) => {
    event.preventDefault();
    const form = event.target;
    const { email, role } = form.elements;
    const emails = unique(
      email.value
        .toLowerCase()
        .split(/[\s,;]+/)
        .filter(Boolean),
    );
    const wrong = emails.find((x) => !isEmail(x));
    if (wrong) {
      toast(tr`“${wrong}” does not look like an e-mail address.`, 'bad');
      return;
    }
    busy(event.submitter, async () => {
      const failed = await inviteAll(drive, chosenFiles(), emails, role.value);
      await refresh();
      if (failed.length) throw new Error(tr`Failed: ${failed.join(' ')}`);
      form.reset();
      toast(tr`Invited.`);
    });
  };
  await Promise.all([
    busy(linkSelect, refresh),
    showRequests($('[data-requests]', el), drive, file, refresh),
  ]);
}
