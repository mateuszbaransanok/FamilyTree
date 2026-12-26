import { invite, listAccess, revoke, setLinkAccess } from '../google/sharing.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { isEmail } from '../lib/text.js';
import { confirmDialog, dialog } from '../ui/dialog.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { busy, toast } from '../ui/feedback.js';
import { selectOptions } from '../ui/form.js';
import { showRequests } from './access-requests.js';
import { invitation, treeLink } from './links.js';
import { ROLE_NAMES, ROLE_OPTIONS } from './roles.js';

const LINK_OPTIONS = [['', tr`Nothing, only invited people`], ...ROLE_OPTIONS];

const otherFiles = (files) =>
  html`<fieldset class="box">
    <legend>Together with files</legend>
    ${files.map(
      (f) =>
        html`<label class="check"
          ><input type="checkbox" name="more" value="${f.id}" /><span>${f.name}</span></label
        >`,
    )}
  </fieldset>`;

const content = (file, others) =>
  html`<h2>Share: ${file.name}</h2>
    <p class="muted">
      Anyone with access sees everything in this file, including addresses and dates of living people.
    </p>
    <div data-requests></div>
    <label>What anyone with the link can do<select data-anyone></select></label>
    <h3>People with access</h3>
    <ul class="list" data-people>
      <li><span class="muted">Checking who has access…</span></li>
    </ul>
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
      ${others.length > 0 && otherFiles(others)}
      <p class="hint">Google will e-mail these addresses a link to the tree.</p>
      <div class="actions">
        <button type="button" class="btn" data-link>Copy link</button>
        <button class="btn primary">Invite</button>
      </div>
    </form>`;

const accessRow = ({ id, email, role }) =>
  html`<li>
    <div><b>${email}</b><small>${ROLE_NAMES[role]}</small></div>
    ${
      role !== 'owner' &&
      html`<button class="btn quiet" data-revoke="${id}" data-email="${email}">Remove</button>`
    }
  </li>`;

const confirmLinkAccess = (file, role) =>
  confirmDialog(
    tr`Turn on link access?`,
    tr`Anyone who gets the link ${role === 'writer' ? tr`can see and change` : tr`can see`} the whole tree “${file.name}”, including data about living people. The link can be passed on.`,
    tr`Turn on access`,
    { kind: 'primary' },
  );

const confirmRevoke = (email, hasLinkAccess) =>
  confirmDialog(
    tr`Remove access?`,
    tr`${email} will lose the invitation to this tree.${hasLinkAccess ? tr` They can still open it through the link while link access is on.` : ''}`,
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
  const chosenFiles = () => {
    const ids = $$('[name=more]:checked', el).map((box) => box.value);
    return [file, ...others.filter((f) => ids.includes(f.id))];
  };
  const refresh = async () => {
    const access = await listAccess(drive, file.id);
    linkRole = access.find((x) => x.anyone)?.role || '';
    put(linkSelect, selectOptions(LINK_OPTIONS, linkRole));
    put($('[data-people]', el), access.filter((x) => !x.anyone).map(accessRow));
  };

  linkSelect.onchange = async () => {
    const role = linkSelect.value;
    if (role && !(await confirmLinkAccess(file, role))) {
      linkSelect.value = linkRole;
      return;
    }
    await busy(linkSelect, async () => {
      await setLinkAccess(drive, file.id, role);
      toast(
        role
          ? tr`Anyone with the link can now open the tree.`
          : tr`Only invited people can now open the tree.`,
      );
    });
    await busy(linkSelect, refresh);
  };
  onButtons(el, {
    revoke: async (id, button) => {
      if (!(await confirmRevoke(button.dataset.email, !!linkRole))) return;
      await busy(button, async () => {
        await revoke(drive, file.id, id);
        await refresh();
      });
    },
    link: (_, button) =>
      busy(button, async () => {
        await navigator.clipboard.writeText(treeLink(chosenFiles().map((f) => f.id)));
        toast(
          linkRole
            ? tr`Link copied. Anyone who gets it can open the tree.`
            : tr`Link copied. It only works for invited people.`,
        );
      }),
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
      toast(tr`“${wrong}” does not look like an e-mail address.`, true);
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
