import test from 'node:test';
import assert from 'node:assert/strict';
import { ourTree, jaworTree } from './helpers/families.js';
import { Store } from '../js/data/store.js';
import { cleanTree } from '../js/data/tree-format.js';
import { DriveFiles } from '../js/google/drive-files.js';
import { fakeDrive, drive, who } from './helpers/google.js';
import { save } from './helpers/save.js';

const PIC = `data:image/jpeg;base64,${'A'.repeat(100000)}`;

test('Google Drive: creating, saving, listing, attaching and no access', async () => {
  const { files, s } = await drive();
  const a = await s.create('My family');
  const b = await s.drive.create(cleanTree(jaworTree()));
  assert.equal(files.get(a).name, 'My family');
  assert.deepEqual(
    files.get(a).sheets.map((t) => [t.title, t.hidden]),
    [
      ['people', false],
      ['relationships', false],
      ['photos', true],
      ['app_data', true],
    ],
  );
  await s.open(a);
  await s.addFirst({ first_name: 'Halina', last_name: 'Jawor', birth_date: '1953-04-18' });
  s.add([b]);
  assert.equal((await s.load()).people.length, 7);
  files.get(b).trashed = true;
  assert.match((await s.load()).lost[0].reason, /bin/);
  await assert.rejects(s.open('foreign'), (e) => e.missing);
});

test('Google Drive: an expired sign-in asks once and retries, and an outage loses nothing', async () => {
  fakeDrive();
  let asked = 0;
  const io = new DriveFiles({ googleClientId: '1-x' }, async () => {
    asked++;
    await null;
    io.session = { token: 'valid', until: Date.now() + 1e6 };
  });
  io.email = 'me@x.pl';
  const s = new Store(io);
  const a = await s.create('My family');
  assert.equal(asked, 1);
  await s.open(a);
  io.session = { token: 'revoked', until: Date.now() + 1e6 };
  await s.addFirst({ first_name: 'Ala', last_name: '' });
  assert.equal(asked, 2);
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) =>
    String(u).includes(':batchUpdate') ? new Response('{}', { status: 503 }) : real(u, o);
  await assert.rejects(save(s, (await s.load()).people[0].id, { patch: { bio: 'x' } }), /right now/);
  globalThis.fetch = real;
  assert.equal((await s.load()).people[0].bio, 'x', 'the change waits for another save');
  await s.saveEdits();
  await s.open(a);
  assert.equal((await s.load()).people[0].bio, 'x');
});

test('a file open to anyone with the link opens without picking, for viewing only until it is picked', async () => {
  const { s, files } = await drive();
  const id = await s.drive.create(cleanTree(ourTree()));
  files.get(id).foreign = true;
  await assert.rejects(s.open(id), (e) => e.missing && e.hidden);
  files.get(id).isPublic = true;
  await s.open(id);
  const { people, access, files: open } = await s.load();
  assert.ok(people.length > 0);
  assert.deepEqual(
    [access.canEdit, open[0].isPublic, open[0].canEdit, open[0].canShare],
    [false, true, false, false],
  );
  files.get(id).foreign = false; // picked in the Google window
  s.add((await s.check([id])).good);
  const after = await s.load();
  assert.deepEqual([after.access.canEdit, after.files.length, after.files[0].isPublic], [true, 1, false]);
});

test('the name of the sheet is the name of the tree', async () => {
  const { s, files } = await drive();
  const id = await s.create('Old name');
  files.get(id).name = 'Renamed on Drive';
  await s.open(id);
  assert.equal((await s.load()).name, 'Renamed on Drive');
});

test('a photo is not sent back to Google with every change, but stays in the file', async () => {
  const { s, log } = await drive();
  const id = await s.drive.create(cleanTree(ourTree()));
  await s.open(id);
  const jozef = await who(s, 'Józef', 'Klonowski');
  await save(s, jozef, { patch: { photo: PIC } });
  log.length = 0;
  await save(s, jozef, { patch: { bio: 'x' } });
  assert.ok(!JSON.stringify(log).includes('AAAAAAAAAA'));
  assert.equal((await s.load()).byId.get(jozef).photo.length, PIC.length);
});

test('a disabled Sheets API gives a clear message', async () => {
  const { s } = await drive();
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({
        error: {
          message: 'Google Sheets API has not been used',
          status: 'PERMISSION_DENIED',
          details: [{ reason: 'SERVICE_DISABLED' }],
        },
      }),
      { status: 403 },
    );
  await assert.rejects(s.create('x'), /Sheets API/);
});

test('a file that is not a Google Sheet does not open', async () => {
  const { s, files } = await drive();
  files.set('copy', { name: 'x.json', mimeType: 'application/json', sheets: [] });
  files.set('image', { name: 'x.png', mimeType: 'image/png', sheets: [] });
  files.set('xl', {
    name: 'x.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    sheets: [],
  });
  for (const id of ['copy', 'image', 'xl'])
    await assert.rejects(s.open(id), (e) => e.missing && /not a Google Sheet/.test(e.message));
});

test('chosen files are checked, and an ordinary sheet does not join the list', async () => {
  const { s, files } = await drive();
  const ok = await s.create('My family');
  const tab = (title, ...cells) => ({
    sheetId: 0,
    title,
    gridProperties: { rowCount: 9, columnCount: 9 },
    cells,
  });
  files.set('budget', { name: 'Budget', sheets: [tab('Sheet1', ['a', 'b'])] });
  files.set('guests', { name: 'Guests', sheets: [tab('people', ['first_name', 'phone'], ['Ala', '1'])] });
  files.set('empty', { name: 'Empty', sheets: [tab('people')] });
  const { good, bad } = await s.check([ok, 'budget', 'guests', 'empty']);
  assert.deepEqual([good, bad.map((f) => f.name)], [[ok], ['Budget', 'Guests', 'Empty']]);
  assert.match(bad[0].reason, /people tab is missing. It contains: Sheet1/);
  assert.match(bad[1].reason, /missing the column last_name/);
  assert.match(bad[2].reason, /missing the columns first_name and last_name/);
  await s.open([ok, 'budget']);
  assert.deepEqual(
    (await s.load()).lost.map((f) => [f.name, f.invalid]),
    [['Budget', true]],
  );
  await assert.rejects(s.open('budget'), (e) => e.invalid && e.missing);
});

test('an unknown error shows the message from Google', async () => {
  const { s } = await drive();
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: { message: 'Invalid requests[0]' } }), { status: 400 });
  await assert.rejects(s.create('x'), /400.*Invalid requests/);
});

test('a connection lost while a file is being read is not a damaged file', async () => {
  const { s } = await drive();
  const [a, b] = [await s.create('A'), await s.create('B')];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const response = await real(url, options);
    if (String(url).includes(`${b}/values`))
      response.text = () => Promise.reject(new TypeError('Failed to fetch'));
    return response;
  };
  await assert.rejects(s.open([a, b]), (error) => error.offline && /No connection/.test(error.message));
});

test('signing in to another account in the middle of work sends nothing and keeps the changes', async () => {
  const { log } = fakeDrive();
  const io = new DriveFiles({ googleClientId: '1-x' }, (signIn) => signIn());
  io.requestToken = async () => ({ access_token: 'valid', expires_in: 3600 });
  globalThis.localStorage = { setItem() {}, getItem: () => null };
  const s = new Store(io);
  const id = await s.create('My family');
  assert.equal(io.email, 'me@x.pl');
  await s.open(id);
  await s.load();
  s.edit('', { create: { first_name: 'Ala' }, file: id }, {});
  io.email = 'someone@else.pl';
  io.session = null;
  log.length = 0;
  await assert.rejects(s.saveEdits(), (error) => error.signedOut && /someone@else.pl/.test(error.message));
  assert.ok(log.every(({ path }) => path.endsWith('/about')));
  assert.deepEqual([io.session, s.steps.length], [null, 1]);
});
