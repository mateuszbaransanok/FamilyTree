// Photos are heavy, so they are read again only when they may have changed. None of them may get lost because of that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groupBy } from '../js/lib/collections.js';
import { PIC, cell, chain, settings, who } from './helpers/google.js';

const OTHER = PIC.replace('AAAA', 'BBBB');

/** `reads(file)`: how many times all its photos were read since the last call. */
async function open() {
  const x = await chain();
  const { s, mine, cousin, log, tab } = x;
  await s.load();
  const reads = (file) => {
    const all = log
      .splice(0)
      .filter(({ path, ranges }) => path.includes(file) && ranges.includes("'photos'"));
    return all.length;
  };
  const patch = async (name, change) => {
    s.edit(await who(s, name), { patch: change }, {});
    await s.saveEdits();
  };
  /** All photos in the sheet, in the order of people. */
  const photos = (file) => {
    const rows = tab(file, 'photos')
      .slice(1)
      .filter(([id]) => id);
    const parts = groupBy(rows, ([id, kind]) => `${id} ${kind}`);
    return [...parts].sort().map(([, list]) => list.map((row) => row[3]).join(''));
  };
  /** Someone else saves from the site, on another computer. */
  const byOther = (file, change) => {
    change(tab(file, 'photos'));
    const grid = tab(file, 'app_data');
    const row = grid.find((cells) => cells[0] === 'settings');
    row[2] = JSON.stringify({ ...settings(grid), saves: [...settings(grid).saves, 'other'] });
  };
  reads('');
  return { ...x, mine, cousin, reads, patch, photos, byOther };
}

test('my saves in a row do not read photos again, also after adding one and removing its person', async () => {
  const { s, mine, reads, patch, photos, tab } = await open();
  await patch('Ja', { photo: PIC });
  await patch('Ja', { grave_photo: PIC, deceased: true });
  await patch('Adam', { photo: OTHER });
  await patch('Ja', { bio: 'x' });
  assert.equal(reads(mine), 0);
  assert.deepEqual(photos(mine), [PIC, PIC, OTHER]);
  const { people } = await s.load();
  assert.deepEqual(
    ['Ja', 'Adam'].map((name) => people.find((p) => p.first_name === name).photo),
    [PIC, OTHER],
  );
  s.edit(await who(s, 'Ja'), { onlyRemove: true, out: [mine] }, {});
  await s.saveEdits();
  await patch('Adam', { bio: 'y' });
  assert.deepEqual([reads(mine), photos(mine)], [0, [OTHER]]);
  assert.equal(cell({ tab }, mine, 2, 'note'), 'y');
});

test('a photo saved by someone else is read and stays, and the other files are not read again', async () => {
  const { s, mine, cousin, log, patch, photos, byOther } = await open();
  await patch('Ja', { photo: PIC });
  byOther(mine, (rows) => (rows[1][3] = rows[1][3].replace('AAAA', 'BBBB')));
  log.length = 0;
  await patch('Ja', { bio: 'x' });
  const full = log.filter(({ ranges }) => ranges.includes("'photos'")).map(({ path }) => path);
  assert.ok(full.length === 1 && full[0].includes(mine) && !full[0].includes(cousin));
  assert.deepEqual(photos(mine), [OTHER]);
  assert.equal((await s.load()).people.find((p) => p.first_name === 'Ja').photo, OTHER);
});

test('photos added by hand are noticed, and a sheet without marks is always read whole', async () => {
  const { mine, reads, patch, photos, tab } = await open();
  await patch('Ja', { photo: PIC });
  tab(mine, 'photos').push(['2', tab(mine, 'photos')[1][1], '1', 'data:image/png;base64,AAAA']);
  reads('');
  await patch('Ja', { photo: OTHER });
  assert.equal(reads(mine), 1);
  assert.deepEqual(photos(mine), [OTHER, 'data:image/png;base64,AAAA']);
  tab(mine, 'app_data').splice(1);
  await patch('Ja', { bio: 'x' });
  assert.equal(reads(mine), 1);
});

test('after a save without an answer the photos are read again or known for sure', async () => {
  for (const reaches of [true, false]) {
    const { s, mine, patch, photos } = await open();
    await patch('Ja', { photo: PIC });
    const real = globalThis.fetch;
    let left = 0;
    globalThis.fetch = async (url, options) => {
      if (String(url).includes(`${mine}:batchUpdate`)) {
        globalThis.fetch = async (...request) => {
          if (left++) return real(...request);
          throw new TypeError('Failed to fetch');
        };
        if (reaches) await real(url, options);
        throw new TypeError('Failed to fetch');
      }
      return real(url, options);
    };
    await assert.rejects(patch('Adam', { photo: OTHER }), (error) => error.offline);
    await s.saveEdits();
    assert.deepEqual(photos(mine), [PIC, OTHER], `reaches: ${reaches}`);
  }
});
