import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveFiles } from '../js/google/drive-files.js';
import { byOrder, filesWithoutCard, peopleWithAccess } from '../js/files/access-list.js';
import { carryOut, emailsIn, planInvites, typedEmails } from '../js/files/invites.js';
import { emailText } from '../js/lib/text.js';
import { letter } from '../js/files/letter.js';
import { shareHints } from '../js/files/share-field.js';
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
    photoLink: `https://lh3.googleusercontent.com/a/u${n}=s64`,
  }));
  const all = [...people, { id: 'link', type: 'anyone', role: 'writer' }];
  globalThis.fetch = async (url) => {
    const from = Number(new URL(url).searchParams.get('pageToken') || 0);
    const nextPageToken = from + 100 < all.length ? String(from + 100) : undefined;
    return new Response(JSON.stringify({ permissions: all.slice(from, from + 100), nextPageToken }));
  };
  const access = await listAccess(io, 'F');
  assert.equal(access.length, 131);
  assert.equal(access[0].photo, 'https://lh3.googleusercontent.com/a/u0=s64');
  assert.deepEqual(access.at(-1), { id: 'link', role: 'writer', email: '', anyone: true, photo: '' });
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

test('one field takes many addresses, and does not guess the ending', () => {
  assert.deepEqual(emailsIn('Ola@x.pl, jan@x.pl;ola@x.pl ewa'), ['ola@x.pl', 'jan@x.pl', 'ewa']);
  assert.deepEqual(emailsIn(' '), []);
});

test('one typed address without @ gets the Gmail ending, several do not', () => {
  assert.deepEqual(typedEmails('Ola '), ['ola@gmail.com']);
  assert.deepEqual(typedEmails('ola@x.pl'), ['ola@x.pl']);
  assert.deepEqual(typedEmails('Jan Kowalski'), ['jan', 'kowalski'], 'then they are refused as wrong');
});

test('an address field takes only the characters of an address, without spaces or separators', () => {
  assert.equal(emailText('ola.kos+1@x.pl'), 'ola.kos+1@x.pl');
  assert.equal(emailText(' óla <kos>@x.pl; '), 'lakos@x.pl');
  assert.equal(emailText('a@x.pl, b@y.pl'), 'a@x.plb@y.pl');
});

test('the invitation has the plain address of the site and fits what people can do', () => {
  globalThis.location = { origin: 'https://x.pl', pathname: '/tree/', search: '?old=1' };
  const files = [{ id: 'ID-1', name: 'Lis family' }];
  const [reader, writer, both] = [['reader'], ['writer', 'writer'], ['reader', 'writer']].map((roles) =>
    letter(files, roles),
  );
  assert.ok(reader.split('\n').includes('https://x.pl/tree/'));
  assert.ok(!reader.includes('ID-1'));
  assert.ok(!reader.includes('Lis family'), 'Google shows what is shared');
  assert.equal(new Set([reader, writer, both]).size, 3);
});

test('the field suggests addresses only once something is typed', () => {
  const contacts = [
    { email: 'ola@x.pl', name: 'Aleksandra Lis' },
    { email: 'jan@x.pl', name: '' },
  ];
  const hints = (typed) => shareHints(contacts, typed).map((x) => x.email);
  assert.deepEqual(hints(''), []);
  assert.deepEqual(hints('ol'), ['ola@x.pl']);
  assert.deepEqual(hints('lis'), ['ola@x.pl']);
});

test('every file gives the addresses of its living people', async () => {
  const s = await start('writer');
  const { accounts } = s.drive.files.ours.data;
  accounts.push({ email: 'jan@x.pl', person: 'jan' }); // he has died
  await s.open(['ours', 'jawor']);
  const emails = async () => {
    const d = await s.load();
    return Object.fromEntries(d.files.map((file) => [file.id, file.emails]));
  };
  const expected = {
    ours: accounts.map(({ email }) => email).filter((email) => email !== 'jan@x.pl'),
    jawor: ['halina@przyklad.pl'],
  };
  assert.deepEqual(await emails(), expected);
});

test('files someone can open but is not in are pointed out, unless they have no card at all', () => {
  const card = { name: 'Ola', lacking: [{ id: 'B' }, { id: 'C' }] };
  const missing = (whose, ids) => filesWithoutCard(whose, ids).map(({ id }) => id);
  assert.deepEqual(missing(card, ['A', 'B']), ['B']);
  assert.deepEqual(missing(card, ['A']), []);
  assert.deepEqual(missing(null, ['A', 'B']), []);
});

test('owners first, then people with a card by name, then the others by address', () => {
  const person = (email, role = 'reader') => ({ email, files: [{ role }] });
  const names = { 'z@x.pl': 'Anna Zając', 'a@x.pl': 'Zofia Nowak', 'me@x.pl': 'Ja' };
  const order = byOrder(
    [person('c@x.pl'), person('a@x.pl'), person('b@x.pl'), person('z@x.pl'), person('me@x.pl', 'owner')],
    (email) => names[email] ?? '',
  );
  assert.deepEqual(
    order.map(({ email }) => email),
    ['me@x.pl', 'z@x.pl', 'a@x.pl', 'b@x.pl', 'c@x.pl'],
  );
});
