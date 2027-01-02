import { DRIVE_FILES } from './drive-api.js';

const permissionsUrl = (file, rest = '') => `${DRIVE_FILES}/${encodeURIComponent(file)}/permissions${rest}`;
const permissionUrl = (file, id) => permissionsUrl(file, `/${encodeURIComponent(id)}`);

/** Google gives long lists in parts. `fields`: what to take from every item. */
async function listAll(drive, url, name, fields = '') {
  const items = [];
  let next = '';
  do {
    const query = new URLSearchParams({ pageSize: 100 });
    if (fields) query.set('fields', `nextPageToken,${name}(${fields})`);
    if (next) query.set('pageToken', next);
    const page = await drive.call(`${url}?${query}`);
    items.push(...(page[name] || []));
    next = page.nextPageToken;
  } while (next);
  return items;
}

export async function listAccess(drive, file) {
  const permissions = await listAll(
    drive,
    permissionsUrl(file),
    'permissions',
    'id,type,role,emailAddress,photoLink',
  );
  return permissions.map(({ id, type, role, emailAddress, photoLink }) => ({
    id,
    role: ['owner', 'writer'].includes(role) ? role : 'reader',
    email: emailAddress || '',
    anyone: type === 'anyone',
    photo: photoLink || '', // the picture of the Google account
  }));
}

/** Without a `message` Google sends no e-mail, which it allows only for addresses with a Google account. */
export function invite(drive, file, email, role, message = '') {
  const query = new URLSearchParams({ sendNotificationEmail: !!message });
  if (message) query.set('emailMessage', message);
  return drive.send('POST', permissionsUrl(file, `?${query}`), { type: 'user', role, emailAddress: email });
}

export const changeRole = (drive, file, id, role) => drive.send('PATCH', permissionUrl(file, id), { role });

export const revoke = (drive, file, id) => drive.call(permissionUrl(file, id), { method: 'DELETE' });
