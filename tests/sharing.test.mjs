import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveFiles } from '../js/google/drive-files.js';
import { answerRequest, listRequests } from '../js/google/sharing.js';

/** `reply`: the text Google sends back. */
function talk(reply) {
  const log = [];
  globalThis.fetch = async (url, { method, body }) => {
    log.push({ method, url: String(url), body: body && JSON.parse(body) });
    return new Response(reply);
  };
  const io = new DriveFiles({ googleClientId: '1-x' }, async () => assert.fail('should not ask'));
  io.session = { token: 'valid', until: Date.now() + 1e6 };
  return { io, log };
}

test('requests for access show who asks and for what', async () => {
  const { io } = talk(
    JSON.stringify({
      accessProposals: [
        { proposalId: 'p1', requesterEmailAddress: 'ola@x.pl', rolesAndViews: [{ role: 'writer' }] },
        { proposalId: 'p2', requesterEmailAddress: 'jan@x.pl', requestMessage: 'Hi' },
      ],
    }),
  );
  assert.deepEqual(await listRequests(io, 'F'), [
    { id: 'p1', email: 'ola@x.pl', message: '', role: 'writer' },
    { id: 'p2', email: 'jan@x.pl', message: 'Hi', role: 'reader' },
  ]);
  assert.deepEqual(await listRequests(talk('{}').io, 'F'), []);
});

test('answering a request survives an empty reply from Google', async () => {
  const { io, log } = talk('');
  await answerRequest(io, 'F', 'p1', 'reader');
  await answerRequest(io, 'F', 'p2', '');
  assert.ok(log[0].url.endsWith('/files/F/accessproposals/p1:resolve'));
  assert.deepEqual(
    log.map((x) => x.body),
    [{ action: 'ACCEPT', role: ['reader'], sendNotification: true }, { action: 'DENY' }],
  );
});
