import test from 'node:test';
import assert from 'node:assert/strict';
import { jaworTree } from './helpers/families.js';
import { cleanTree } from '../js/data/tree-format.js';
import { HEAD, arrangeColumns, columnMoves } from '../js/sheet/columns.js';
import { fromGrids } from '../js/sheet/read.js';
import { TABS, VERSION } from '../js/sheet/tabs.js';
import { toGrids } from '../js/sheet/write.js';
import { readFileSync } from 'node:fs';
import { drive, who, chain, settings } from './helpers/google.js';
import { save } from './helpers/save.js';

const sample = () => JSON.parse(readFileSync(new URL('./fixtures/sheet.json', import.meta.url)));
const asFile = (g, name) => ({
  name,
  sheets: Object.entries(TABS)
    .filter(([k]) => g[k])
    .map(([k, t]) => ({
      sheetId: t.id,
      title: t.title,
      gridProperties: { rowCount: 200, columnCount: 26 },
      cells: structuredClone(g[k]),
    })),
});

test('saving gives the same layout as the sample, so it cannot change unnoticed', () => {
  const g = sample();
  const { data, keep, issues } = fromGrids(g, 'ARKUSZ', 'x');
  assert.deepEqual(issues, []);
  assert.deepEqual(toGrids(cleanTree(data), keep), g);
});

test('missing columns are reported and take their place on save', async () => {
  const { s, files, tab } = await drive();
  const old = sample();
  const isOld = (_, i) => !['birth_place', 'grave_gps'].includes(HEAD.people[i]);
  old.people = old.people.map((row) => row.filter(isOld));
  files.set('missing', asFile(old, 'No columns'));
  await s.open('missing');
  assert.match((await s.load()).files[0].issues[0].text, /missing columns: birth_place, grave_gps/);
  await save(s, await who(s, 'Filip'), { patch: { bio: 'x' } });
  assert.deepEqual(tab('missing', 'people')[0], HEAD.people);
});

test('column moves put new columns in place and leave your own where they were', () => {
  const header = ['id', 'first_name', 'job', 'last_name', 'note'];
  const columns = arrangeColumns({ header });
  const now = [...header, ...columns.filter((c) => c.from === null).map((c) => c.name)];
  for (const { from, to } of columnMoves({ header }, columns)) now.splice(to, 0, ...now.splice(from, 1));
  assert.deepEqual(
    now,
    columns.map((c) => c.name),
  );
  assert.deepEqual(
    [now.slice(0, 5), now.at(-1)],
    [['id', 'email', 'first_name', 'job', 'last_name'], 'note'],
  );
});

test('a save erases nothing of what someone added to the sheet', async () => {
  const { s, files, tab } = await drive();
  const own = sample();
  own.people = own.people.map((row, i) => [
    ...HEAD.people.map((_, k) => row[k] ?? ''),
    i ? `row ${i}` : 'job',
  ]);
  own.rels.push(['1', 'neighbour', '2']);
  files.set('own', asFile(own, 'Own'));
  files
    .get('own')
    .sheets.push({ sheetId: 105, title: 'recipes', gridProperties: {}, cells: [['cake', 'eggs']] });
  await s.open('own');
  const { people, files: opened } = await s.load();
  assert.equal(people.length, 8);
  assert.match(opened[0].issues[0].text, /unknown relation “neighbour”. Possible: parent, couple/);
  await save(s, await who(s, 'Filip'), { patch: { bio: 'x' } });
  const { saves, ...rest } = settings(tab('own', 'app_data'));
  assert.deepEqual([rest, saves.length], [{ format: VERSION, last: 8 }, 1]);
  assert.deepEqual([tab('own', 'people')[0].at(-1), tab('own', 'people')[1].at(-1)], ['job', 'row 1']);
  assert.ok(tab('own', 'relationships').some((row) => row[1] === 'neighbour'));
  assert.ok(files.get('own').sheets.some((sheet) => sheet.title === 'recipes'));
});

test('a sheet from a newer site: it does not open, and when attached it does not block mine', async () => {
  const x = await chain();
  const { s, cousin, tab } = x;
  const row = [['settings', '1', JSON.stringify({ format: VERSION + 1 })]];
  tab(cousin, 'app_data').splice(1, 9, ...row);
  await s.open(x.all);
  assert.match((await s.load()).lost[0].reason, /newer version of the site/);
  await assert.rejects(s.open(cousin), (e) => /newer version/.test(e.message) && !e.missing);
});

test('a sheet converted from Excel has other tab numbers and extra lists, but works the same', async () => {
  const { s, files } = await drive();
  const g = toGrids(cleanTree(jaworTree()));
  files.set('from-excel', {
    name: 'family',
    sheets: [
      ...Object.entries(TABS).map(([k, t], i) => ({
        sheetId: 7000 + i,
        title: t.title,
        gridProperties: { rowCount: 20, columnCount: 12 },
        cells: g[k],
      })),
      { sheetId: 9, title: 'lists', gridProperties: { rowCount: 5, columnCount: 2 }, cells: [] },
    ],
  });
  await s.open('from-excel');
  const filip = await who(s, 'Filip');
  await save(s, filip, { patch: { bio: 'new' } });
  await s.open('from-excel');
  const d = await s.load();
  assert.deepEqual(
    [d.name, d.people.length, d.byId.get(filip).bio, files.get('from-excel').sheets.length],
    ['family', 7, 'new', 5],
  );
});

test('a save cuts off the empty columns on the right, but never one with data', async () => {
  const { s, files, tab } = await drive();
  const wide = sample();
  wide.people = wide.people.map((row, i) => [
    ...HEAD.people.map((_, k) => row[k] ?? ''),
    i ? `job ${i}` : 'job',
  ]);
  files.set('wide', asFile(wide, 'Wide'));
  await s.open('wide');
  await save(s, await who(s, 'Filip'), { patch: { bio: 'x' } });
  const row = tab('wide', 'people').find((cells) => cells.includes('Filip'));
  assert.deepEqual([row.at(-2), row.at(-1)], ['x', 'job 7']);
  const widths = files.get('wide').sheets.map((sheet) => sheet.gridProperties.columnCount);
  assert.deepEqual(widths, [HEAD.people.length + 1, 4, 4, 3], 'also in tabs with no other changes');
});
