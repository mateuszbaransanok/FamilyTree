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
  const permissions = await listAll(drive, permissionsUrl(file), 'permissions', 'id,type,role,emailAddress');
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

export const changeRole = (drive, file, id, role) => drive.send('PATCH', permissionUrl(file, id), { role });

export const revoke = (drive, file, id) => drive.call(permissionUrl(file, id), { method: 'DELETE' });

// ---- Requests for access. Google lets people send them only on its own page, but the owner can answer here. ----
const requestsUrl = (file, rest = '') => `${DRIVE_FILES}/${encodeURIComponent(file)}/accessproposals${rest}`;

export async function listRequests(drive, file) {
  const accessProposals = await listAll(drive, requestsUrl(file), 'accessProposals');
  return accessProposals.map(({ proposalId, requesterEmailAddress, requestMessage, rolesAndViews = [] }) => ({
    id: proposalId,
    email: requesterEmailAddress,
    message: requestMessage || '',
    role: rolesAndViews.some(({ role }) => role === 'writer') ? 'writer' : 'reader',
  }));
}

/** `role`: 'reader', 'writer' or '' to decline. */
export const answerRequest = (drive, file, id, role) =>
  drive.send(
    'POST',
    requestsUrl(file, `/${encodeURIComponent(id)}:resolve`),
    role ? { action: 'ACCEPT', role: [role], sendNotification: true } : { action: 'DENY' },
  );

// ---- Everyone with the link ----
/** `role`: 'reader', 'writer' or '' (link access off). */
export async function setLinkAccess(drive, file, role) {
  const current = (await listAccess(drive, file)).find((p) => p.anyone);
  if (!role) {
    if (current) await revoke(drive, file, current.id);
  } else if (current) await changeRole(drive, file, current.id, role);
  else await drive.send('POST', permissionsUrl(file), { type: 'anyone', role, allowFileDiscovery: false });
}
