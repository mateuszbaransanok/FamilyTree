// Giving access to people by their addresses: what has to be sent to Google and how.
import { changeRole, invite } from '../google/sharing.js';
import { unique } from '../lib/collections.js';
import { messageOf } from '../lib/errors.js';
import { fullEmail, lower } from '../lib/text.js';

/** Addresses from one field. */
export const emailsIn = (text) =>
  unique(
    text
      .toLowerCase()
      .split(/[\s,;]+/)
      .filter(Boolean),
  );

/** What was typed in the field: one address may leave out the Gmail ending (ola → ola@gmail.com), several may not. */
export function typedEmails(text) {
  const emails = emailsIn(text);
  return emails.length === 1 ? emails.map(fullEmail) : emails;
}

/** `list`: [{ file, access }], `people`: [{ email, role }]. Returns [{ file, email, role, id }], where `id` is the access someone already has, but of another kind. */
export function planInvites(list, people) {
  return list.flatMap(({ file, access }) =>
    people.flatMap(({ email, role }) => {
      const known = access.find((x) => !x.anyone && lower(x.email) === email);
      const isSettled = known && (known.role === role || known.role === 'owner');
      return isSettled ? [] : [{ file, email, role, id: known?.id }];
    }),
  );
}

/** One e-mail is enough for all the files, but Google insists on one for each when the address has no Google account. */
async function inviteQuietly(drive, file, email, role, message) {
  try {
    await invite(drive, file.id, email, role);
  } catch (error) {
    if (error.offline || error.signedOut) throw error;
    await invite(drive, file.id, email, role, message);
  }
}

/** What failed, for the person who shares. */
export const failureText = (email, file, error) => `${email} (${file.name}): ${messageOf(error)}`;

/** One below another when there are more of them. `failed`: from failureText(). */
export const listFailures = (failed) => (failed.length > 1 ? ['', ...failed].join('\n') : failed.join(''));

/** Returns descriptions of what failed. */
export async function carryOut(drive, plan, message) {
  const failed = [];
  const notified = new Set();
  for (const { file, email, role, id } of plan)
    try {
      if (id) await changeRole(drive, file.id, id, role);
      else if (notified.has(email)) await inviteQuietly(drive, file, email, role, message);
      else {
        await invite(drive, file.id, email, role, message);
        notified.add(email);
      }
    } catch (error) {
      console.warn(error);
      failed.push(failureText(email, file, error));
    }
  return failed;
}
