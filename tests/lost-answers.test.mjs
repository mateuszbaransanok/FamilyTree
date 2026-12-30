// Saves that break off: Google may have saved the changes although no answer came.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanTree } from '../js/data/tree-format.js';
import { T, cell, drive, settings, who } from './helpers/google.js';

/** `reaches`: whether the lost save got to Google. `count`: how many requests in a row fail, starting with the save to `file`. */
function breakSave(file, { reaches, count = 1 }) {
  const real = globalThis.fetch;
  let left = 0;
  let isBroken = false;
  globalThis.fetch = async (url, options) => {
    const isSave = String(url).includes(`${file}:batchUpdate`);
    if (isSave && !isBroken) [isBroken, left] = [true, count];
    if (!left) return real(url, options);
    left--;
    if (isSave && reaches) await real(url, options);
    throw new TypeError('Failed to fetch');
  };
}

async function open(...trees) {
  const x = await drive();
  const ids = [];
  for (const people of trees) ids.push(await x.s.drive.create(cleanTree({ ...T(people), name: people[0] })));
  await x.s.open(ids);
  await x.s.load();
  const names = (file) =>
    x
      .tab(file, 'people')
      .slice(1)
      .map((row) => row[2])
      .filter(Boolean);
  const create = (first_name, file) => x.s.edit('', { create: { first_name }, files: [file] }, {});
  const patch = async (name, change) => x.s.edit(await who(x.s, name), { patch: change }, {});
  return { ...x, ids, names, create, patch };
}

test('a save whose answer is lost is found in the sheet', async () => {
  const { s, ids, names, create, tab } = await open(['a|Jan|Lis|1950']);
  create('Iga', ids[0]);
  breakSave(ids[0], { reaches: true });
  await s.saveEdits();
  assert.deepEqual([names(ids[0]), s.steps.length], [['Jan', 'Iga'], 0]);
  assert.equal(settings(tab(ids[0], 'app_data')).saves.length, 2);
});

test('trying again after an outage adds nobody twice, and saves what was added since', async () => {
  for (const reaches of [true, false]) {
    const { s, ids, names, create, patch, tab } = await open(['a|Jan|Lis|1950']);
    const iga = create('Iga', ids[0]);
    breakSave(ids[0], { reaches, count: 2 });
    await assert.rejects(s.saveEdits(), (error) => error.offline);
    tab(ids[0], 'people')[1][8] = 'Opole'; // someone else, in the meantime
    s.edit(iga, { patch: { bio: 'later' } }, {});
    create('Ula', ids[0]);
    await patch('Jan', { bio: 'x' });
    await s.saveEdits();
    assert.deepEqual(names(ids[0]), ['Jan', 'Iga', 'Ula'], `reaches: ${reaches}`);
    const notes = [1, 2].map((number) => cell({ tab }, ids[0], number, 'note'));
    assert.deepEqual([...notes, cell({ tab }, ids[0], 1, 'residence')], ['x', 'later', 'Opole']);
  }
});

test('finishing a save in the other files keeps what others wrote there', async () => {
  for (const [broken, reaches] of [
    [1, false],
    [1, true],
    [0, true],
  ]) {
    const x = await open(['a|Jan|Lis|1950'], ['a|Ola|Kos|1960', 'b|Ewa|Kos|1962']);
    const [a, b] = x.ids;
    x.create('Iga', a);
    x.create('Ula', b);
    await x.patch('Ola', { address: 'Nysa' });
    breakSave(x.ids[broken], { reaches, count: 2 });
    await assert.rejects(x.s.saveEdits(), (error) => !!error.isPartial === (broken === 1));
    x.tab(b, 'people')[2][12] = 'from someone else';
    await x.s.saveEdits();
    assert.deepEqual([x.names(a), x.names(b)], [['Jan', 'Iga'], ['Ola', 'Ewa', 'Ula']]); // prettier-ignore
    assert.deepEqual([cell(x, b, 1, 'residence'), cell(x, b, 2, 'note')], ['Nysa', 'from someone else']);
    const { people } = await x.s.load();
    assert.equal(people.length, 5);
  }
});

test('adding yourself again after a lost answer adds nobody', async () => {
  const { s, names } = await drive().then((x) => ({
    ...x,
    names: (file) =>
      x
        .tab(file, 'people')
        .slice(1)
        .map((row) => row[2]),
  }));
  const id = await s.create('X');
  await s.open(id);
  breakSave(id, { reaches: true, count: 2 });
  await assert.rejects(s.addFirst({ first_name: 'Ala' }), (error) => error.offline);
  await s.addFirst({ first_name: 'Ala' });
  assert.deepEqual(names(id), ['Ala']);
});

test('a save that never gets an answer gives up, so the page is not stuck', async () => {
  const { s, ids, create } = await open(['a|Jan|Lis|1950']);
  create('Iga', ids[0]);
  const [real, timeout] = [globalThis.fetch, AbortSignal.timeout];
  AbortSignal.timeout = () => {
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 0);
    return stop.signal;
  };
  globalThis.fetch = (url, options = {}) => {
    if (!String(url).includes(`${ids[0]}:batchUpdate`)) return real(url, options);
    if (!options.signal) return Promise.reject(new Error('a save without a time limit'));
    return new Promise((resolve, reject) =>
      options.signal.addEventListener('abort', () => reject(options.signal.reason)),
    );
  };
  try {
    await assert.rejects(s.saveEdits(), (error) => error.offline);
  } finally {
    [globalThis.fetch, AbortSignal.timeout] = [real, timeout];
  }
});
