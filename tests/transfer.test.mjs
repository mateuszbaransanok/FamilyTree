import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { isCopying, planCopy, planRemoval, updatedIn } from '../js/data/transfer-plan.js';
import { drive, T } from './helpers/google.js';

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
    await s.open(ids);
    return s.load();
  };
  await load();
  const id = (n) => `n${n}-${a}`;
  return { ...x, a, b, load, id };
}
const names = (d) => d.people.map((p) => p.first_name).sort();
const places = (d) => Object.fromEntries(d.people.map((p) => [p.first_name, p.sources.join('')]));

const namesIn = (d, ids) => [...ids].map((x) => d.byId.get(x).first_name).sort();
const failingFor = (file) => {
  const real = globalThis.fetch;
  globalThis.fetch = (url, o) =>
    String(url).includes(file) && o?.method === 'POST'
      ? Promise.reject(new TypeError('network'))
      : real(url, o);
  return () => {
    globalThis.fetch = real;
  };
};

test('a branch goes to a new file by copying and then removing, and no relationship is lost', async () => {
  const { s, a, b, id, load } = await open();
  const ids = [id(3), id(4), id(5)];
  await s.transfer({ ids, to: [b], order: [a] });
  let d = await load();
  assert.deepEqual(places(d), { Jan: '0', Ewa: '0', Adam: '01', Ola: '01', Bez: '01' });
  const { connecting, gone, lost } = planRemoval(d, ids, [0]);
  assert.deepEqual([namesIn(d, connecting.keys()), gone, lost], [['Adam'], [], []]);
  assert.deepEqual(namesIn(d, connecting.get(id(3)).relatives), ['Ewa', 'Jan']);
  await s.transfer({ ids, from: [a], stay: [...connecting.keys()] });
  d = await load();
  assert.deepEqual(places(d), { Jan: '0', Ewa: '0', Adam: '01', Ola: '1', Bez: '1' });
  assert.equal(d.parentChild.length, 4);
});

test('without the people who connect the files, the plan says which relationships are lost', async () => {
  const { s, a, b, id, load } = await open();
  const ids = [id(3), id(4), id(5)];
  await s.transfer({ ids, to: [b], order: [a] });
  const before = await load();
  const { lost } = planRemoval(before, ids, [0], () => false);
  assert.deepEqual(lost.map((pair) => namesIn(before, pair).join('-')).sort(), ['Adam-Ewa', 'Adam-Jan']);
  await s.transfer({ ids, from: [a], stay: [] });
  const d = await load();
  assert.deepEqual(places(d), { Jan: '0', Ewa: '0', Adam: '1', Ola: '1', Bez: '1' });
  assert.equal(d.parentChild.length, 2);
});

test('someone without data who connects the files stays with the child they are recognised by', async () => {
  const { s, a, b, id, load } = await open(
    T(['j|Jan|Lis|1950-01-01', 'm||||F', 'o|Ola|Lis|1980|F'], 'j>m m>o'),
  );
  const ids = [id(2), id(3)];
  await s.transfer({ ids, to: [b], order: [a] });
  const before = await load();
  const { connecting, staying } = planRemoval(before, ids, [0]);
  assert.deepEqual([...connecting.keys()], [id(2)]);
  assert.equal(connecting.get(id(2)).helper, id(3));
  assert.equal(staying.get(0).size, 2);
  await s.transfer({ ids, from: [a], stay: [id(2)] });
  const d = await load();
  assert.deepEqual([d.people.length, d.parentChild.length], [3, 2]);
});

test('someone who is not chosen does not fall apart when the relative they are recognised by goes away', async () => {
  const { s, a, b, id, load } = await open(T(['m||||F', 'o|Ola|Lis|1980|F'], 'm>o'));
  await s.transfer({ ids: [id(1), id(2)], to: [b], order: [a] });
  await load();
  await assert.rejects(s.transfer({ ids: [id(2)], from: [a], stay: [] }), /too little is known/);
  assert.equal(s.steps.length, 0);
});

test('entries joined only through a third one do not fall apart when it goes away', async () => {
  const { s } = await drive();
  const make = (name, person, email) =>
    s.drive.create(
      cleanTree({ ...T([person, 'z|Leon|Kot|1970']), accounts: email ? [{ email, person: 'x' }] : [], name }),
    );
  const a = await make('A', 'x|Janek|Lis|1951', 'jan@x.pl');
  const b = await make('B', 'x|Jan|Lis|1950', 'jan@x.pl');
  const c = await make('C', 'x|Jan|Lis|1950');
  await s.open([a, b, c]);
  const jan = (await s.load()).people.find((p) => p.sources.length === 3 && p.last_name === 'Lis').id;
  await assert.rejects(s.transfer({ ids: [jan], from: [b], stay: [] }), /Nothing was changed/);
  assert.equal(s.steps.length, 0);
});

test('nobody blocks copying: who cannot be recognised is named before it and becomes two people', async () => {
  const { s, a, b, id, load } = await open(T(['m||||F', 'o|Ola|Lis|1980|F'], 'm>o'));
  const separate = async (ids) => planCopy(await load(), ids, [0], 1).separate;
  assert.deepEqual(await separate([id(1), id(2)]), [], 'the daughter tells who she is');
  assert.deepEqual(await separate([id(1)]), [id(1)]);
  await s.transfer({ ids: [id(1)], to: [b], order: [a] });
  assert.deepEqual(
    (await load()).people.map((p) => p.sources.join('')),
    ['0', '0', '1'],
  );
});

test('two people with the same data cannot get into one file by copying', async () => {
  const twins = T(['x|Jan|Lis|1950-01-01', 'y|Jan|Lis|1950-01-01']);
  const { s, a, b, id } = await open(T(['a|Jan|Lis|1950-01-01']), twins);
  await assert.rejects(s.transfer({ ids: [id(1)], to: [b], order: [a] }), /tell them apart/);
});

/** Jan in both files, with different and missing data. */
async function openDiffering() {
  const [first, second] = [T(['a|Jan|Lis|1950-01-01']), T(['x|Jan|Lis|1950-01-01'])];
  Object.assign(first.people[0], { bio: 'only in A', address: 'Gdynia' });
  Object.assign(second.people[0], { address: 'Sopot', cemetery: 'only in B' });
  first.accounts = [{ email: 'jan@x.pl', person: 'a' }];
  return open(first, second);
}

test('copying overwrites the data that differs, but an empty field erases nothing', async () => {
  const { s, a, b, id, load } = await openDiffering();
  const plan = planCopy(await load(), [id(1)], [0, 1], 1);
  assert.deepEqual(plan.changes.map(({ field, from, to }) => [field, from, to]).sort(), [
    ['account', '', 'jan@x.pl'],
    ['address', 'Sopot', 'Gdynia'],
    ['bio', '', 'only in A'],
  ]);
  assert.equal(updatedIn(plan).length, 1);
  await s.transfer({ ids: [id(1)], to: [b], order: [a, b] });
  assert.equal(isCopying(planCopy(await load(), [id(1)], [0, 1], 1)), false, 'nothing more to copy');
  const d = await load([b]);
  const [jan] = d.people;
  assert.deepEqual([jan.bio, jan.address, jan.cemetery], ['only in A', 'Gdynia', 'only in B']);
  assert.equal(d.emailIn(jan.id, 0), 'jan@x.pl');
});

test('the order of files decides whose data is copied, no matter how the list goes', async () => {
  const { s, a, b, id, load } = await openDiffering();
  const d = await load();
  const changed = (order, i) =>
    planCopy(d, [id(1)], order, i)
      .changes.map(({ field }) => field)
      .sort();
  assert.deepEqual(changed([1, 0], 1), ['account', 'bio'], 'B is first, so it only gets what it lacks');
  assert.deepEqual(changed([1, 0], 0), ['address', 'cemetery']);
  await s.transfer({ ids: [id(1)], to: [a], order: [b, a] });
  const [jan] = (await load([a])).people;
  assert.deepEqual([jan.bio, jan.address, jan.cemetery], ['only in A', 'Sopot', 'only in B']);
});

test('a person missing in the first file comes from the next one', async () => {
  const { s, a, b, id, load } = await open(undefined, T(['x|Iga|Mak|1970-01-01']));
  const c = await s.drive.create(cleanTree({ ...T([]), name: 'C' }));
  const d = await load([a, b, c]);
  const iga = d.people.find((p) => p.first_name === 'Iga').id;
  assert.equal(planCopy(d, [id(1), iga], [0, 1], 2).added.length, 2);
  await s.transfer({ ids: [id(1), iga], to: [c], order: [a, b] });
  assert.deepEqual(names(await load([c])), ['Iga', 'Jan']);
});

test('copying adds missing relationships, takes their kind from the first file and removes none', async () => {
  const people = ['a|Jan|Lis|1950-01-01', 'b|Ewa|Lis|1952-01-01', 'c|Adam|Lis|1980-01-01'];
  const [first, second] = [T(people, 'a>c b>c'), T(people, 'a>c')];
  second.partnerships.push({ a_id: 'a', b_id: 'b', kind: 'marriage' });
  second.parentChild[0].kind = 'adoptive';
  const { s, a, b, id, load } = await open(first, second);
  const plan = planCopy(await load(), [id(3)], [0], 1);
  assert.deepEqual([plan.related.length, plan.rekinded.map(({ kind }) => kind)], [1, ['biological']]);
  await s.transfer({ ids: [id(3)], to: [b], order: [a] });
  const d = await load([b]);
  assert.deepEqual(
    [d.parentChild.map(({ kind }) => kind), d.partnerships.length],
    [['biological', 'biological'], 1],
  );
});

test('a file that already knows everything is not worth copying to', async () => {
  const { id, load } = await open(undefined, T(['x|Jan|Lis|1950-01-01']));
  const d = await load();
  assert.equal(isCopying(planCopy(d, [id(1)], [0], 1)), false);
  assert.equal(isCopying(planCopy(d, [id(1)], [0], 0)), false);
  assert.equal(isCopying(planCopy(d, [id(1), id(3)], [0], 1)), true);
});

test('removing: people in no other file disappear, and they do not count as connecting', async () => {
  const { s, a, b, id, load } = await open();
  const before = await load();
  const { connecting, gone, removedFrom } = planRemoval(before, [id(3), id(4)], [0]);
  assert.deepEqual([connecting.size, namesIn(before, gone), removedFrom(0).length], [0, ['Adam', 'Ola'], 2]);
  await s.transfer({ ids: [id(3), id(4)], from: [a], stay: [] });
  const d = await load();
  assert.deepEqual(places(d), { Jan: '0', Ewa: '0', Bez: '0' });
  assert.equal(d.parentChild.length, 0);
  assert.equal((await load([b])).people.length, 0, 'the other file is as it was');
});

test('an interrupted copying or removal can be finished without writing twice', async () => {
  const { s, a, b, id, load, log } = await open();
  const c = await s.drive.create(cleanTree({ ...T([]), name: 'C' }));
  await load([a, b, c]);
  const finish = async (transfer, broken, written) => {
    const repair = failingFor(broken);
    await assert.rejects(s.transfer(transfer), (error) => error.isPartial);
    repair();
    log.length = 0;
    await s.finishTransfer();
    assert.ok(!log.some(({ method, path }) => method === 'POST' && path.includes(written)));
  };
  await finish({ ids: [id(1)], to: [b, c], order: [a] }, c, b);
  assert.equal(places(await load([a, b, c])).Jan, '012');
  await finish({ ids: [id(1)], from: [b, c], stay: [] }, c, b);
  assert.equal(places(await load([a, b, c])).Jan, '0');
});

test('people can be copied to a hidden file and removed from it, and it stays hidden', async () => {
  const { s, a, b, id } = await open();
  s.setHidden(b, true);
  const seen = async () => {
    const d = await s.load();
    return [d.files.map((f) => f.id), d.hidden.map((f) => [f.id, f.count])];
  };
  await seen();
  await s.transfer({ ids: [id(1), id(2)], to: [b], order: [a] });
  assert.deepEqual(await seen(), [[a], [[b, 2]]]);
  assert.deepEqual(await seen(), [[a], [[b, 2]]], 'also after refreshing');
  assert.deepEqual(names(s.describeOnly([b])), ['Ewa', 'Jan']);
  await s.transfer({ ids: [id(1)], from: [b], stay: [] });
  assert.deepEqual(await seen(), [[a], [[b, 1]]]);
});
