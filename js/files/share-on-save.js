// Sharing chosen on the card, under the address. It waits with the other changes and goes out only once they are saved.
import { listAccess } from '../google/sharing.js';
import { tr } from '../i18n/i18n.js';
import { isEmail, lower, namesOfFiles } from '../lib/text.js';
import { carryOut, failureText, planInvites } from './invites.js';
import { letter } from './letter.js';
import { roleName } from './roles.js';

/**
 * Whether sharing with an address may be offered: it is new, or written in a file I can share. An address that comes only
 * from a file of someone else could have been put there to get access.
 */
export const isOwnAddress = (data, email) =>
  !data.accounts.has(email) ||
  [...data.files, ...data.hidden].some((file) => file.canShare && file.emails.includes(email));

/** Whom the card can share with and what, or null when there is nobody or nothing. `ids`: the files with the person. */
export function shareTarget({ data, store }, { account, deceased }, ids) {
  const email = lower(account);
  const files = data.files.filter((file) => file.canShare && ids.includes(file.id));
  const canOffer = isEmail(email) && email !== store.email && !deceased && isOwnAddress(data, email);
  return canOffer && files.length ? { email, files } : null;
}

/** What was chosen for this address in the changes waiting so far, as the fields of the card. `shareMessage` is empty until someone writes their own. */
export function shareWaiting(steps, account) {
  const share = steps.findLast(({ info }) => info.share?.email === lower(account))?.info.share;
  return { share: share?.role ?? '', shareMessage: share?.message ?? '' };
}

/** The choice from the card, for the list of changes: { share, lines }, or null when nothing has changed. */
export function shareChange(app, values, ids) {
  const target = shareTarget(app, values, ids);
  if (!target) return null;
  const { email, files } = target;
  const role = values.share || '';
  const message = (role && values.shareMessage?.trim()) || '';
  const before = shareWaiting(app.store.steps, email);
  const isSameRole = role === before.share;
  const isSameText = message === before.shareMessage;
  if (isSameRole && isSameText) return null;
  const show = (x) => (x ? `${roleName(x)} (${namesOfFiles(files)})` : '');
  const line = (label, from, to) => ({ label, from: from || undefined, to });
  return {
    share: { email, role, files, message },
    lines: [
      ...(isSameRole ? [] : [line(tr`Share with ${email}`, show(before.share), show(role))]),
      ...(isSameText ? [] : [line(tr`Text of the invitation`, before.shareMessage, message)]),
    ],
  };
}

/** Everyone to share with after the save: the last choice for each address. */
export function sharesOf(steps) {
  const last = new Map(steps.flatMap(({ info }) => (info.share ? [[info.share.email, info.share]] : [])));
  return [...last.values()].filter(({ role }) => role);
}

/** Shares of the steps that got saved. `result`: from writeChanges(). When the changes are gone, nobody gets an invitation. */
export const savedShares = (steps, { skipped, isDiscarded }) =>
  isDiscarded ? [] : sharesOf(steps.filter((step) => !skipped.has(step)));

/** `data`: the saved tree. An address that did not get to any card, or got to someone deceased, is left out. A file that Google does not describe does not stop the others. Returns descriptions of what failed. */
export async function sendShares({ drive }, data, shares) {
  const wanted = shares.filter(({ email }) => {
    const p = data.byId.get(data.accounts.get(email));
    return p && !p.deceased;
  });
  const failed = [];
  for (const { email, role, files, message } of wanted) {
    const readAccess = async (file) => {
      try {
        return [{ file, access: await listAccess(drive, file.id) }];
      } catch (error) {
        console.warn(error);
        failed.push(failureText(email, file, error));
        return [];
      }
    };
    const list = await Promise.all(files.map(readAccess));
    const plan = planInvites(list.flat(), [{ email, role }]);
    failed.push(...(await carryOut(drive, plan, message || letter(files, [role]))));
  }
  return failed;
}
