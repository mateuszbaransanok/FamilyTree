import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveFiles } from '../js/google/drive-files.js';
import { filesWithoutCard, peopleWithAccess, sameAsIn } from '../js/files/access-list.js';
import { carryOut, emailsIn, planInvites } from '../js/files/invites.js';
import { letter } from '../js/files/letter.js';
import { fileNamed, shareHints } from '../js/files/share-field.js';
import { changeRole, listAccess } from '../js/google/sharing.js';
import { start } from './helpers/fake-files.js';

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

test('a long list of people is read to the end, also when link access comes last', async () => {
  const { io } = talk('');
  const people = Array.from({ length: 130 }, (_, n) => ({
    id: `u${n}`,
    type: 'user',
    role: 'reader',
    emailAddress: `u${n}@x.pl`,
  }));
  const all = [...people, { id: 'link', type: 'anyone', role: 'writer' }];
  globalThis.fetch = async (url) => {
    const from = Number(new URL(url).searchParams.get('pageToken') || 0);
    const nextPageToken = from + 100 < all.length ? String(from + 100) : undefined;
    return new Response(JSON.stringify({ permissions: all.slice(from, from + 100), nextPageToken }));
  };
  const access = await listAccess(io, 'F');
  assert.equal(access.length, 131);
  assert.deepEqual(access.at(-1), { id: 'link', role: 'writer', email: '', anyone: true });
});

test('changing what someone can do keeps their entry and sends only the new role', async () => {
  const { io, log } = talk('{}');
  await changeRole(io, 'F', 'u1', 'reader');
  assert.deepEqual([log[0].method, log[0].body], ['PATCH', { role: 'reader' }]);
  assert.ok(log[0].url.endsWith('/files/F/permissions/u1'));
});

test('sharing skips those who already have this access and changes a different one', () => {
  const [a, b] = [{ id: 'A' }, { id: 'B' }];
  const access = [
    { id: 'o', email: 'me@x.pl', role: 'owner' },
    { id: 'u', email: 'Ola@x.pl', role: 'reader' },
  ];
  const plan = (role) =>
    planInvites(
      [
        { file: a, access },
        { file: b, access: [] },
      ],
      ['ola@x.pl', 'me@x.pl'].map((email) => ({ email, role })),
    ).map((x) => [x.file.id, x.email, x.id]);
  const onB = [
    ['B', 'ola@x.pl', undefined],
    ['B', 'me@x.pl', undefined],
  ];
  assert.deepEqual(plan('reader'), onB);
  assert.deepEqual(plan('writer'), [['A', 'ola@x.pl', 'u'], ...onB]);
});

test('one person gets one e-mail for all the files, unless Google insists on more', async () => {
  const plan = ['A', 'B'].map((id) => ({ file: { id, name: id }, email: 'ola@x.pl', role: 'reader' }));
  const { io, log } = talk('{}');
  assert.deepEqual(await carryOut(io, plan, 'Hello & welcome'), []);
  const queries = () => log.map(({ url }) => new URL(url).searchParams);
  assert.deepEqual(
    queries().map((query) => [query.get('sendNotificationEmail'), query.get('emailMessage')]),
    [
      ['true', 'Hello & welcome'],
      ['false', null],
    ],
  );

  const send = globalThis.fetch;
  globalThis.fetch = (url, options) =>
    String(url).includes('Email=false')
      ? new Response('{"error":{"message":"no Google account"}}', { status: 400 })
      : send(url, options);
  log.length = 0;
  assert.deepEqual(await carryOut(io, plan, 'Hi'), []);
  assert.deepEqual(
    queries().map((query) => query.get('emailMessage')),
    ['Hi', 'Hi'],
  );
});

test('people are listed once, with their access to every file', () => {
  const [a, b] = [{ id: 'A' }, { id: 'B' }];
  const list = [
    {
      file: a,
      access: [
        { id: '1', email: 'Ola@x.pl', role: 'reader' },
        { id: '2', email: 'me@x.pl', role: 'owner' },
        { id: 'link', email: '', role: 'reader', anyone: true },
      ],
    },
    { file: b, access: [{ id: '3', email: 'ola@x.pl', role: 'writer' }] },
  ];
  assert.deepEqual(
    peopleWithAccess(list).map(({ email, files }) => [email, files.map(({ id, role }) => [id, role])]),
    [
      [
        'me@x.pl',
        [
          ['2', 'owner'],
          ['', ''],
        ],
      ],
      [
        'ola@x.pl',
        [
          ['1', 'reader'],
          ['3', 'writer'],
        ],
      ],
    ],
  );
});

test('the ending of a Gmail address may be left out', () => {
  assert.deepEqual(emailsIn('Ola, jan@x.pl;ola@gmail.com'), ['ola@gmail.com', 'jan@x.pl']);
  assert.deepEqual(emailsIn(' '), []);
});

test('the invitation has the plain address of the site and fits what people can do', () => {
  globalThis.location = { origin: 'https://x.pl', pathname: '/tree/', search: '?old=1' };
  const files = [{ id: 'ID-1', name: 'A' }];
  const [reader, writer, both] = [['reader'], ['writer', 'writer'], ['reader', 'writer']].map((roles) =>
    letter(files, roles),
  );
  assert.ok(reader.split('\n').includes('https://x.pl/tree/'));
  assert.ok(!reader.includes('ID-1'));
  assert.equal(new Set([reader, writer, both]).size, 3);
});

test('everyone from one file can get the others, and what they already have stays', () => {
  const file = (id) => ({ id, name: id });
  const user = (id, role) => ({ id, email: `${id}@x.pl`, role });
  const list = [
    { file: file('A'), access: [user('me', 'owner'), user('ola', 'writer'), user('jan', 'reader')] },
    { file: file('B'), access: [user('me', 'owner'), user('ewa', 'reader')] },
    { file: file('C'), access: [user('me', 'owner'), user('ola', 'reader')] },
  ];
  const people = peopleWithAccess(list);
  const given = (from, ids) => sameAsIn(people, from, ids).map(({ email, role }) => `${email} ${role}`);
  assert.deepEqual(given('A', ['B']), ['jan@x.pl reader', 'ola@x.pl writer']);
  assert.deepEqual(given('C', ['A', 'B']), ['ola@x.pl reader']);
  assert.deepEqual(given('A', ['A']), []);
  assert.deepEqual(
    planInvites(list.slice(0, 2), sameAsIn(people, 'C', ['A', 'B'])).map((x) => `${x.file.id} ${x.email}`),
    ['B ola@x.pl'],
    'Ola still edits A',
  );
});

test('the field takes the name of a file, and suggests files and addresses', () => {
  const files = ['Family Lis', 'Family Kos', 'Ola'].map((name) => ({ id: name, name, count: 1 }));
  const named = (typed) => fileNamed(files, typed)?.id;
  assert.deepEqual(['family lis', 'ola', 'fam kos', 'family', 'fam ily', 'ola@x.pl', ''].map(named), [
    'Family Lis',
    'Ola',
    'Family Kos',
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
  const contacts = [
    { email: 'ola@x.pl', name: 'Aleksandra Lis' },
    { email: 'jan@x.pl', name: '' },
  ];
  const hints = (typed) => shareHints({ files, contacts }, typed).map((x) => x.id || x.email);
  assert.deepEqual(hints(''), ['Family Lis', 'Family Kos', 'Ola']);
  assert.deepEqual(hints('ol'), ['Ola', 'ola@x.pl']);
  assert.deepEqual(hints('lis'), ['Family Lis', 'ola@x.pl']);
});

test('every file gives the addresses of its living people, also when it is hidden', async () => {
  const s = await start('writer');
  const { accounts } = s.drive.files.ours.data;
  accounts.push({ email: 'jan@x.pl', person: 'jan' }); // he has died
  await s.open(['ours', 'jawor']);
  const emails = async () => {
    const d = await s.load();
    return Object.fromEntries([...d.files, ...d.hidden].map((file) => [file.id, file.emails]));
  };
  const expected = {
    ours: accounts.map(({ email }) => email).filter((email) => email !== 'jan@x.pl'),
    jawor: ['halina@przyklad.pl'],
  };
  assert.deepEqual(await emails(), expected);
  s.hidden.add('jawor');
  s.files = null;
  await s.readAll();
  assert.deepEqual(await emails(), expected);
});

test('files someone can open but is not in are pointed out, unless they have no card at all', () => {
  const card = { name: 'Ola', lacking: [{ id: 'B' }, { id: 'C' }] };
  const missing = (whose, ids) => filesWithoutCard(whose, ids).map(({ id }) => id);
  assert.deepEqual(missing(card, ['A', 'B']), ['B']);
  assert.deepEqual(missing(card, ['A']), []);
  assert.deepEqual(missing(null, ['A', 'B']), []);
  assert.deepEqual(missing({}, ['A', 'B']), [], 'the card is in a hidden file');
});
