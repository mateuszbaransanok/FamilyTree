import { DRIVE_FILES } from './drive-api.js';

const permissionsUrl = (file, rest = '') => `${DRIVE_FILES}/${encodeURIComponent(file)}/permissions${rest}`;
const permissionUrl = (file, id) => permissionsUrl(file, `/${encodeURIComponent(id)}`);

export async function listAccess(drive, file) {
  const { permissions } = await drive.call(
    permissionsUrl(file, '?pageSize=100&fields=permissions(id,type,role,emailAddress)'),
  );
  return permissions.map(({ id, type, role, emailAddress }) => ({
    id,
    role: ['owner', 'writer'].includes(role) ? role : 'reader',
    email: emailAddress || '',
    anyone: type === 'anyone',
  }));
}

export const invite = (drive, file, email, role, message) =>
  drive.send(
    'POST',
    permissionsUrl(file, `?sendNotificationEmail=true&emailMessage=${encodeURIComponent(message)}`),
    { type: 'user', role, emailAddress: email },
  );

export const revoke = (drive, file, id) => drive.call(permissionUrl(file, id), { method: 'DELETE' });

/** `role`: 'reader', 'writer' or '' (link access off). */
export async function setLinkAccess(drive, file, role) {
  const current = (await listAccess(drive, file)).find((p) => p.anyone);
  if (!role) {
    if (current) await revoke(drive, file, current.id);
  } else if (current) await drive.send('PATCH', permissionUrl(file, current.id), { role });
  else await drive.send('POST', permissionsUrl(file), { type: 'anyone', role, allowFileDiscovery: false });
}
