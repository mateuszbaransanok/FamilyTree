// Sharing chosen on the card: it waits for the save, and only then goes to Google.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../js/family/family-index.js';
import { listFailures } from '../js/files/invites.js';
import { savedShares, sendShares, shareTarget, sharesOf } from '../js/files/share-on-save.js';
import { commitDraft, commitNewPerson } from '../js/person/commit.js';
import { createDraft } from '../js/person/draft.js';
import { T, drive } from './helpers/google.js';

async function open() {
  const { s } = await drive();
  const id = await s.drive.create({ ...T(['a|Jan|Lis|1950|M', 'b|Ola|Lis|1980|F'], 'a>b'), name: 'First' });
  await s.open([id]);
  const app = { store: s };
  const reload = async () => {
    const data = await s.load();
    data.files.forEach((file) => (file.canShare = true));
    Object.assign(app, { data, access: data.access, ix: buildIndex(data) });
  };
  await reload();
  const edit = (values) => {
    const ola = app.data.people.find((p) => p.first_name === 'Ola');
    app.draft = createDraft(app, ola);
    Object.assign(app.draft.values, values);
    return commitDraft(app);
  };
  return { app, id, reload, edit };
}
const roles = (app) => sharesOf(app.store.steps).map(({ email, role }) => [email, role]);

test('a tick under the address waits with the changes, and the next card remembers it', async () => {
  const { app, reload, edit } = await open();
  assert.ok(edit({ account: 'Ola@x.pl', share: 'reader' }));
  assert.deepEqual(roles(app), [['ola@x.pl', 'reader']]);
  await reload();
  assert.equal(edit({}), false, 'nothing new to save');
  assert.equal(app.draft.values.share, 'reader');
  assert.ok(edit({ share: 'writer' }));
  assert.deepEqual(roles(app), [['ola@x.pl', 'writer']]);
  await reload();
  assert.ok(edit({ share: '' }));
  assert.deepEqual(roles(app), []);
});

test('own text of the invitation waits too, and the usual one is not listed', async () => {
  const { app, reload, edit } = await open();
  edit({ account: 'ola@x.pl', share: 'writer' });
  assert.equal(app.store.steps[0].info.lines.length, 2);
  await reload();
  assert.ok(edit({ shareMessage: 'Hello' }));
  assert.equal(app.store.steps[1].info.lines.length, 1);
  assert.equal(sharesOf(app.store.steps)[0].message, 'Hello');
});

test('sharing alone is a change to save, and leaves the data as it was', async () => {
  const { app, reload, edit } = await open();
  edit({ account: 'ola@x.pl' });
  await app.store.saveEdits();
  await reload();
  const before = JSON.stringify(app.data.people);
  assert.ok(edit({ share: 'writer' }));
  assert.deepEqual(roles(app), [['ola@x.pl', 'writer']]);
  await app.store.saveEdits();
  await reload();
  assert.equal(JSON.stringify(app.data.people), before);
});

test('someone new can be shared with at once, and the choice does not get into their data', async () => {
  const { app, id } = await open();
  const person = { first_name: 'Ewa', account: 'ewa@x.pl' };
  commitNewPerson(app, person, [id], { share: 'writer', shareMessage: '' });
  assert.deepEqual(roles(app), [['ewa@x.pl', 'writer']]);
  assert.ok(!('share' in app.store.steps[0].card.create));
});

test('nothing to tick for oneself, the deceased, a wrong address or files of someone else', async () => {
  const { app, id } = await open();
  const target = (values) => shareTarget(app, values, [id]);
  assert.equal(target({ account: 'ola@x.pl' }).email, 'ola@x.pl');
  assert.equal(target({ account: app.store.email }), null);
  assert.equal(target({ account: 'ola@x.pl', deceased: true }), null);
  assert.equal(target({ account: 'ola' }), null);
  app.data.files[0].canShare = false;
  assert.equal(target({ account: 'ola@x.pl' }), null);
});

test('only addresses that got to a card are shared with, and access is given once', async () => {
  const calls = [];
  const io = {
    call: async () => ({
      permissions: [{ id: 'u', type: 'user', role: 'writer', emailAddress: 'ola@x.pl' }],
    }),
    send: async (method, url, body) => calls.push([method, body.emailAddress, body.role]),
  };
  const files = [{ id: 'F', name: 'First' }];
  const data = {
    accounts: new Map([
      ['ola@x.pl', 'b'],
      ['ewa@x.pl', 'c'],
    ]),
    byId: new Map([
      ['b', {}],
      ['c', {}],
    ]),
  };
  globalThis.location ??= { origin: 'https://x.pl', pathname: '/' };
  const shares = ['ola@x.pl', 'ewa@x.pl', 'nobody@x.pl'].map((email) => ({ email, role: 'writer', files }));
  assert.deepEqual(await sendShares({ drive: io }, data, shares), []);
  assert.deepEqual(calls, [['POST', 'ewa@x.pl', 'writer']]);
});

test('a file whose access cannot be read does not stop the others: everyone gets the files that work', async () => {
  const calls = [];
  const io = {
    call: async (url) => {
      if (url.includes('BROKEN')) throw new Error('No answer');
      return { permissions: [] };
    },
    send: async (method, url, body) => calls.push([body.emailAddress, /files\/(\w+)/.exec(url)[1]]),
  };
  const files = ['F', 'BROKEN', 'G'].map((id) => ({ id, name: `File ${id}` }));
  const emails = ['ola@x.pl', 'ewa@x.pl', 'iza@x.pl'];
  const data = {
    accounts: new Map(emails.map((email) => [email, email])),
    byId: new Map(emails.map((email) => [email, {}])),
  };
  globalThis.location ??= { origin: 'https://x.pl', pathname: '/' };
  const shares = emails.map((email) => ({ email, role: 'reader', files }));
  const failed = await sendShares({ drive: io }, data, shares);
  assert.deepEqual(
    calls,
    emails.flatMap((email) => [
      [email, 'F'],
      [email, 'G'],
    ]),
  );
  assert.equal(failed.length, 3);
  emails.forEach((email, i) => assert.ok(failed[i].startsWith(`${email} (File BROKEN): `)));
});

test('failures stand one below another, and a single one stays in the sentence', () => {
  assert.equal(listFailures(['a: no']), 'a: no');
  assert.equal(listFailures(['a: no', 'b: no']), '\na: no\nb: no');
});

test('only the saved steps share: a skipped one does not, and none when the rest of the save was skipped', async () => {
  const { app, id } = await open();
  commitNewPerson(app, { first_name: 'Ewa', account: 'ewa@x.pl' }, [id], {
    share: 'writer',
    shareMessage: '',
  });
  commitNewPerson(app, { first_name: 'Iza', account: 'iza@x.pl' }, [id], {
    share: 'reader',
    shareMessage: '',
  });
  const [ewa, iza] = app.store.steps;
  const emails = (result) => savedShares([ewa, iza], result).map(({ email }) => email);
  assert.deepEqual(emails({ skipped: new Set(), isDiscarded: false }), ['ewa@x.pl', 'iza@x.pl']);
  assert.deepEqual(emails({ skipped: new Set([ewa]), isDiscarded: false }), ['iza@x.pl']);
  assert.deepEqual(emails({ skipped: new Set(), isDiscarded: true }), []);
});

test('no sharing with an address that only a file of someone else gives', () => {
  const data = {
    files: [
      { id: 'mine', canShare: true, emails: ['ola@x.pl'] },
      { id: 'theirs', canShare: false, emails: ['ola@x.pl', 'stranger@x.pl'] },
    ],
    hidden: [],
    accounts: new Map([
      ['ola@x.pl', 'p1'],
      ['stranger@x.pl', 'p2'],
    ]),
  };
  const app = { data, store: { email: 'me@x.pl' } };
  const emailOf = (account) => shareTarget(app, { account }, ['mine'])?.email ?? null;
  assert.equal(emailOf('ola@x.pl'), 'ola@x.pl', 'written in my file too');
  assert.equal(emailOf('new@x.pl'), 'new@x.pl', 'typed on the card');
  assert.equal(emailOf('stranger@x.pl'), null);
});
