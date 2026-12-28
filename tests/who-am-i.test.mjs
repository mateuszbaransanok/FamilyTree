import test from 'node:test';
import assert from 'node:assert/strict';
import { whoCanBeMe } from '../js/app/who-am-i.js';
import { commitAccount } from '../js/person/commit.js';
import { chain, cell, readOnly, who } from './helpers/google.js';

test('pointing to yourself writes the address on that card, in every file that may be edited', async () => {
  const x = await chain();
  const { s, mine, cousin, wife } = x;
  readOnly(x, wife);
  await s.open(x.all);
  const data = await s.load();
  const app = { store: s, data, access: data.access };
  const names = (people) => people.map((p) => p.first_name).sort();
  assert.deepEqual(names(whoCanBeMe(app)), ['Adam', 'Ja', 'Ola'], 'Ewa is only in a view-only file');
  commitAccount(app, data.byId.get(await who(s, 'Ola')), 'me@x.pl');
  await s.saveEdits();
  const now = await s.load();
  assert.equal(now.byId.get(now.access.me).first_name, 'Ola');
  assert.deepEqual([cell(x, cousin, 2, 'email'), cell(x, wife, 2, 'email')], ['me@x.pl', '']);
  assert.equal(cell(x, mine, 1, 'email'), '');
  assert.deepEqual(names(whoCanBeMe({ data: now, access: now.access })), ['Adam', 'Ja']);
});
