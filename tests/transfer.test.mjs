import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { decide, effectsOf, sensibleActions } from '../js/files/transfer-effects.js';
import { planTransfer } from '../js/data/transfer.js';
import { saveNote } from '../js/person/save-notes.js';
import { drive, T } from './helpers/google.js';
import { save } from './helpers/save.js';

/** Jan and Ewa > Adam > Ola, and Adam's partner without a year of birth. */
const FAMILY = [
  'a|Jan|Lis|1950-01-01',
  'b|Ewa|Lis|1952-01-01',
  'c|Adam|Lis|1980-01-01',
  'd|Ola|Lis|2005-01-01',
  'e|Bez|Roku',
];

async function open(first = T(FAMILY, 'a>c b>c c>d e>d'), second = T([])) {
  const x = await drive();
  const { s } = x;
  const a = await s.drive.create(cleanTree({ ...first, name: 'A' }));
  const b = await s.drive.create(cleanTree({ ...second, name: 'B' }));
  const load = async (ids = [a, b]) => {
    await s.open(ids, { keepOrder: true });
    return s.load();
  };
  await load();
  const id = (n) => `n${n}-${a}`;
  return { ...x, a, b, load, id };
}
const names = (d) => d.people.map((p) => p.first_name).sort();
const places = (d) => Object.fromEntries(d.people.map((p) => [p.first_name, p.sources.join('')]));

test('moving a branch: whoever is related to someone who does not move stays in the old file too', async () => {
  const { s, a, b, id, load } = await open();
  await s.transfer({ ids: [id(3), id(4), id(5)], from: [a], to: [b] });
  const d = await load();
  assert.deepEqual(places(d), { Jan: '0', Ewa: '0', Adam: '01', Ola: '1', Bez: '1' });
  assert.equal(d.parentChild.length, 4);
  assert.deepEqual(names(await load([a])), ['Adam', 'Ewa', 'Jan']);
  assert.equal((await load([b])).parentChild.length, 2, 'the new file knows the whole branch');
});

test('moving someone who cannot be in two files: their relative also appears in the new one', async () => {
  const { s, a, b, id, load } = await open();
  await s.transfer({ ids: [id(5)], from: [a], to: [b] });
  const d = await load();
  assert.deepEqual(places(d), { Jan: '0', Ewa: '0', Adam: '0', Ola: '01', Bez: '1' });
  assert.equal(d.parentChild.length, 4);
});

test('a person without data can be moved to one file, but not copied', async () => {
  const { s, a, b, id, load } = await open(T(['a|Bez|Roku', 'b|Tez|Bez'], 'a>b'));
  await assert.rejects(s.transfer({ ids: [id(1)], from: [], to: [b] }), /year of birth/);
  await assert.rejects(s.transfer({ ids: [id(1)], from: [b], to: [b] }), /year of birth/);
  assert.equal(s.steps.length, 0, 'nothing waits to be saved');
  await s.transfer({ ids: [id(1)], from: [a], to: [b] });
  const d = await load();
  assert.deepEqual([places(d), d.parentChild.length], [{ Bez: '1', Tez: '0' }, 0]);
});

test('the card moves a person without data too, warns about lost relations, but does not copy them', async () => {
  const { s, a, b, id, load } = await open(T(['a|Bez|Roku', 'b|Tez|Bez'], 'a>b'));
  const d = await load();
  const note = (out, more) =>
    saveNote(
      { data: d, access: d.access },
      d.byId.get(id(1)),
      {},
      {
        saveTo: new Set([b]),
        removeFrom: new Set(out),
        ...more,
      },
    ).toString();
  assert.match(note([a]), /will be lost.*Tez Bez/);
  assert.doesNotMatch(note([]), /will be lost/);
  assert.doesNotMatch(note([a], { removedRelations: new Set([`child ${id(2)}`]) }), /will be lost/);
  await assert.rejects(save(s, id(1), { files: [a, b] }), /year of birth/);
  s.discardEdits();
  await save(s, id(1), { patch: { bio: 'x' }, files: [b], out: [a] });
  const after = await load();
  assert.deepEqual([places(after), after.parentChild.length], [{ Bez: '1', Tez: '0' }, 0]);
  assert.equal(after.people.find((p) => p.first_name === 'Bez').bio, 'x');
});

test('someone already in the new file gets the data and address only the old one had', async () => {
  const second = T(['x|Jan|Lis|1950-01-01']);
  const first = T(FAMILY);
  Object.assign(first.people[0], { bio: 'only in A' });
  first.accounts = [{ email: 'jan@x.pl', person: 'a' }];
  const { s, a, b, id, load } = await open(first, second);
  await s.transfer({ ids: [id(1)], from: [a], to: [b] });
  const d = await load([b]);
  assert.deepEqual([d.people[0].bio, d.emailIn(d.people[0].id, 0)], ['only in A', 'jan@x.pl']);
});

test('the new file is written first, and an interrupted move can be finished', async () => {
  const { s, a, b, id, load, log } = await open();
  const real = globalThis.fetch;
  globalThis.fetch = (url, o) =>
    String(url).includes(a) && o?.method === 'POST' ? Promise.reject(new TypeError('network')) : real(url, o);
  await assert.rejects(
    s.transfer({ ids: [1, 2, 3, 4, 5].map(id), from: [a], to: [b] }),
    (error) => error.isPartial && /B/.test(error.message),
  );
  globalThis.fetch = real;
  log.length = 0;
  await s.finishTransfer();
  assert.ok(!log.some(({ method, path }) => method === 'POST' && path.includes(b)));
  const d = await load();
  assert.deepEqual([d.people.length, places(d).Jan, places(d).Adam], [5, '1', '1']);
});

test('two people with the same data cannot get into one file by copying', async () => {
  const twins = T(['x|Jan|Lis|1950-01-01', 'y|Jan|Lis|1950-01-01']);
  const { s, b, id } = await open(T(['a|Jan|Lis|1950-01-01']), twins);
  await assert.rejects(s.transfer({ ids: [id(1)], from: [], to: [b] }), /tell them apart/);
});

test('the numbers shown before a move are the same as after it', async () => {
  const { s, a, b, id, load } = await open();
  const d = await load();
  const ids = [id(3), id(4), id(5)];
  const [first, second] = effectsOf(d, ids, { from: [0], to: [1] }, planTransfer(d, ids, [0], [1]));
  assert.deepEqual([first.stay, first.removed, first.kept], [3, 2, 1]);
  assert.deepEqual([second.stay, second.added, second.relatives], [0, 3, 0]);
  await s.transfer({ ids, from: [a], to: [b] });
  assert.deepEqual([(await load([a])).people.length, (await load([b])).people.length], [3, 3]);
});

const able = (d, ids) =>
  sensibleActions(d, ids).map((x) => `${x.from ? 'remove' : ''} ${x.to ? 'add' : ''}`.trim());

test('an action makes sense only when it changes something in the file', async () => {
  const { id, load } = await open(undefined, T(['x|Jan|Lis|1950-01-01']));
  const d = await load();
  assert.deepEqual(able(d, []), ['', '']);
  assert.deepEqual(able(d, [id(3)]), ['remove', 'add']);
  assert.deepEqual(able(d, [id(1), id(3)]), ['remove', 'remove add']);
  assert.deepEqual(able(d, [id(1)]), ['remove', 'remove'], 'B already knows all about Jan');
});

test('adding someone who is already there makes sense when the file gets data or relationships', async () => {
  const first = T(FAMILY, 'a>c b>c c>d e>d');
  Object.assign(first.people[0], { bio: 'only in A' });
  const { s, a, b, id, load } = await open(first, T(['x|Jan|Lis|1950-01-01', 'y|Adam|Lis|1980-01-01']));
  const d = await load();
  assert.deepEqual(able(d, [id(1)]), ['remove', 'remove add'], 'the relationship of Jan and Adam');
  const { effects } = decide(d, [id(1)], { from: [0], to: [1] });
  assert.deepEqual([effects[1].added, effects[1].updated, effects[1].related], [0, 1, 1]);
  await s.transfer({ ids: [id(1)], from: [a], to: [b], keeping: [] });
  const after = await load([b]);
  assert.deepEqual(
    [after.people.find((p) => p.first_name === 'Jan').bio, after.parentChild.length],
    ['only in A', 1],
  );
  assert.deepEqual(able(await load(), []), ['', '']);
});

test('removing without a new file: people in no other file disappear with their relationships', async () => {
  const { s, a, b, id, load } = await open(undefined, T(['x|Adam|Lis|1980-01-01', 'y|Jan|Lis|1950-01-01']));
  const before = await load();
  const ids = [id(3), id(4)];
  const { gone, lost, keep } = planTransfer(before, ids, [0], []);
  const name = (x) => before.byId.get(x).first_name;
  assert.deepEqual(
    [[...gone].map(name), lost.map(({ pair }) => pair.map(name)), keep.size],
    [
      ['Ola'],
      [
        ['Jan', 'Adam'],
        ['Ewa', 'Adam'],
      ],
      0,
    ],
  );
  const [first, second] = effectsOf(before, ids, { from: [0], to: [] }, planTransfer(before, ids, [0], []));
  assert.deepEqual([first.removed, first.stay, second.removed, second.stay], [2, 3, 0, 2]);
  await s.transfer({ ids, from: [a], to: [] });
  const d = await load();
  assert.deepEqual(places(d), { Jan: '01', Ewa: '0', Adam: '1', Bez: '0' });
  assert.equal(d.parentChild.length, 0);
  assert.equal((await load([b])).people.length, 2, 'the other file is as it was');
});

test('an interrupted removal from two files can be finished', async () => {
  const { s, a, b, id, load } = await open(undefined, T(['x|Jan|Lis|1950-01-01']));
  const real = globalThis.fetch;
  globalThis.fetch = (url, o) =>
    String(url).includes(b) && o?.method === 'POST' ? Promise.reject(new TypeError('network')) : real(url, o);
  await assert.rejects(s.transfer({ ids: [id(1)], from: [a, b], to: [] }), (error) => error.isPartial);
  globalThis.fetch = real;
  await s.finishTransfer();
  assert.deepEqual(names(await load()), ['Adam', 'Bez', 'Ewa', 'Ola']);
});

test('moving without keeping relations: everyone leaves the old file, and the plan says what is lost', async () => {
  const { s, a, b, id, load } = await open();
  const before = await load();
  const ids = [id(3), id(4), id(5)];
  const plan = planTransfer(before, ids, [0], [1], { keeping: [] });
  const name = (x) => before.byId.get(x).first_name;
  assert.deepEqual(
    [plan.keep.size, plan.bring.size, plan.lost.map(({ pair }) => pair.map(name).join('-')).sort()],
    [0, 0, ['Adam-Ewa', 'Adam-Jan']],
  );
  await s.transfer({ ids, from: [a], to: [b], keeping: [] });
  const d = await load();
  assert.deepEqual(places(d), { Jan: '0', Ewa: '0', Adam: '1', Ola: '1', Bez: '1' });
  assert.equal(d.parentChild.length, 2);
});

test('without keeping relations, one with someone already in the new file still goes there', async () => {
  const { s, a, b, id, load } = await open(undefined, T(['x|Jan|Lis|1950-01-01']));
  const { lost } = planTransfer(await load(), [id(3)], [0], [1], { keeping: [] });
  assert.ok(!lost.some(({ pair }) => pair.includes(id(1))));
  await s.transfer({ ids: [id(3)], from: [a], to: [b], keeping: [] });
  assert.equal((await load([b])).parentChild.length, 1);
});

test('relations can be kept only when someone still leaves the old file', async () => {
  const { id, load } = await open();
  const d = await load();
  const can = (numbers, to = [1]) => decide(d, numbers.map(id), { from: [0], to }).canKeep.length > 0;
  assert.equal(can([3]), false, 'Adam has parents and a child there, so he would stay');
  assert.equal(can([3, 4]), false, 'Ola has another parent there');
  assert.equal(can([3, 4, 5]), true);
  assert.equal(can([3], []), true, 'removing alone keeps nobody');
});

test('copying updates someone who is already there, but keeps the values that differ', async () => {
  const [first, second] = [T(['a|Jan|Lis|1950-01-01']), T(['x|Jan|Lis|1950-01-01'])];
  Object.assign(first.people[0], { bio: 'only in A', address: 'Gdynia' });
  Object.assign(second.people[0], { address: 'Sopot' });
  const { s, b, id, load } = await open(first, second);
  const d = await load();
  assert.deepEqual(able(d, [id(1)]), ['remove', 'remove add']);
  assert.equal(decide(d, [id(1)], { from: [], to: [1] }).effects[1].updated, 1);
  await s.transfer({ ids: [id(1)], from: [], to: [b] });
  assert.deepEqual(able(await load(), [id(1)]), ['remove', 'remove'], 'nothing more to update');
  const { people } = await load([b]);
  assert.deepEqual([people[0].bio, people[0].address], ['only in A', 'Sopot']);
});

test('relations are kept or not for each file people are removed from', async () => {
  const x = await open(
    T(['a|Jan|Lis|1950-01-01', 'c|Adam|Lis|1980-01-01', 'd|Ola|Lis|2005-01-01'], 'a>c c>d'),
  );
  const { s, a, b, id, load } = x;
  const both = T(['c|Adam|Lis|1980-01-01', 'd|Ola|Lis|2005-01-01', 'f|Iga|Lis|2007-01-01'], 'c>d c>f');
  const c = await s.drive.create(cleanTree({ ...both, name: 'C' }));
  const d = await load([a, b, c]);
  const ids = [id(2), id(3)]; // Adam has Jan in A and Iga in C, Ola goes with him
  const { tied, canKeep, keeping, plan } = decide(d, ids, { from: [0, 2], to: [1] }, (i) => i === 0);
  assert.deepEqual([[...tied].sort(), canKeep, keeping], [[0, 2], [0, 2], [0]]);
  const name = (p) => d.byId.get(p).first_name;
  assert.deepEqual(
    plan.lost.map(({ pair, files }) => [...pair.map(name), ...files]),
    [['Adam', 'Iga', 2]],
  );
  await s.transfer({ ids, from: [a, c], to: [b], keeping: [a] });
  assert.deepEqual(places(await load([a, b, c])), { Jan: '0', Adam: '01', Ola: '1', Iga: '2' });
});

test('people can be moved to a hidden file and out of it, and it stays hidden', async () => {
  const { s, a, b, id, load, log } = await open();
  s.setHidden(b, true);
  const seen = async () => {
    const d = await s.load();
    return [names(d), d.files.map((f) => f.id), d.hidden.map((f) => [f.id, f.count])];
  };
  await seen();
  assert.deepEqual(names(s.describeOnly([a, b])), names(s.describeOnly([a])));
  await s.transfer({ ids: [id(1), id(2)], from: [a], to: [b], keeping: [] });
  const after = [['Adam', 'Bez', 'Ola'], [a], [[b, 2]]];
  assert.deepEqual(await seen(), after);
  assert.deepEqual(await seen(), after, 'also after refreshing');
  assert.deepEqual(names(s.describeOnly([b])), ['Ewa', 'Jan']);

  const real = globalThis.fetch;
  globalThis.fetch = (url, o) =>
    String(url).includes(b) && o?.method === 'POST' ? Promise.reject(new TypeError('network')) : real(url, o);
  const jan = s.describeOnly([b]).people.find((p) => p.first_name === 'Jan').id;
  await assert.rejects(s.transfer({ ids: [jan], from: [b], to: [a] }), (error) => error.isPartial);
  assert.ok(s.hidden.has(b));
  globalThis.fetch = real;
  log.length = 0;
  await s.finishTransfer();
  assert.ok(!log.some(({ method, path }) => method === 'POST' && path.includes(a)));
  assert.deepEqual(await seen(), [['Adam', 'Bez', 'Jan', 'Ola'], [a], [[b, 1]]]);
  assert.deepEqual(places(await load()), { Adam: '0', Bez: '0', Ola: '0', Jan: '0', Ewa: '1' });
});
