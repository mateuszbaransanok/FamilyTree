// Two people saving to the same file at the same time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cell, chain, who } from './helpers/google.js';

/** Runs `action` right after a file is read, which is when a save is being prepared. The check before it is a read too. */
function afterReading(file, action, times = 1) {
  const real = globalThis.fetch;
  let left = times;
  let isOpening = false;
  globalThis.fetch = async (url, options) => {
    const response = await real(url, options);
    if (String(url).includes(`${file}?fields=properties`)) isOpening = true;
    if (left && isOpening && String(url).includes(`${file}/values`)) {
      isOpening = false;
      left--;
      action();
    }
    return response;
  };
}

test('a change made by someone between the read and the save stays', async () => {
  const x = await chain();
  const { s, mine, wife } = x;
  await s.load();
  s.edit(await who(s, 'Ja'), { patch: { address: 'Opole' } }, {});
  s.edit(await who(s, 'Ewa'), { patch: { address: 'Nysa' } }, {});
  const people = x.tab(wife, 'people');
  afterReading(wife, () => (people[1][people[0].indexOf('note')] = 'from someone else'));
  await s.saveEdits();
  assert.deepEqual(
    [cell(x, mine, 1, 'residence'), cell(x, wife, 1, 'residence'), cell(x, wife, 1, 'note')],
    ['Opole', 'Nysa', 'from someone else'],
  );
});

test('when others save all the time, nothing is overwritten and the changes wait', async () => {
  const x = await chain();
  const { s, mine } = x;
  await s.load();
  s.edit(await who(s, 'Ja'), { patch: { address: 'Opole' } }, {});
  const people = x.tab(mine, 'people');
  let n = 0;
  afterReading(mine, () => (people[1][people[0].indexOf('note')] = `note ${++n}`), 3);
  await assert.rejects(s.saveEdits(), (error) => error.isOutdated);
  assert.deepEqual([cell(x, mine, 1, 'residence'), cell(x, mine, 1, 'note'), s.steps.length], ['', 'note 3', 1]); // prettier-ignore
  await s.saveEdits();
  assert.deepEqual([cell(x, mine, 1, 'residence'), cell(x, mine, 1, 'note')], ['Opole', 'note 3']);
});
