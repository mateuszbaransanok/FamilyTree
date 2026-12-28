// A fake Google: it checks our requests, not Google itself.
import assert from 'node:assert/strict';
import { matchPeople } from '../../js/data/match.js';
import { Store } from '../../js/data/store.js';
import { cleanTree } from '../../js/data/tree-format.js';
import { DriveFiles } from '../../js/google/drive-files.js';
import { HEAD } from '../../js/sheet/columns.js';
import './fake-files.js';

export function fakeDrive() {
  const files = new Map();
  const log = [];
  let n = 0;
  const blank = (p) => ({ ...p, cells: [] });
  const apply = (f, requests) => {
    for (const r of requests) {
      if (r.addSheet) f.sheets.push(blank(r.addSheet.properties));
      if (r.updateSheetProperties) {
        const { sheetId, gridProperties } = r.updateSheetProperties.properties;
        const s = f.sheets.find((x) => x.sheetId === sheetId);
        Object.assign(s.gridProperties, gridProperties);
        for (const row of s.cells) {
          const cut = row.splice(s.gridProperties.columnCount);
          assert.ok(!cut.some(Boolean), 'a column with data was cut off');
        }
      }
      if (r.moveDimension) {
        const { source, destinationIndex } = r.moveDimension;
        for (const row of f.sheets.find((s) => s.sheetId === source.sheetId).cells) {
          while (row.length <= source.startIndex) row.push('');
          row.splice(destinationIndex, 0, ...row.splice(source.startIndex, 1));
        }
      }
      if (!r.updateCells) continue;
      const { range: g, rows } = r.updateCells;
      const s = f.sheets.find((x) => x.sheetId === g.sheetId);
      assert.ok(
        g.endRowIndex <= s.gridProperties.rowCount && g.endColumnIndex <= s.gridProperties.columnCount,
        'write outside the sheet',
      );
      assert.ok(rows.length <= g.endRowIndex - g.startRowIndex);
      for (let y = g.startRowIndex; y < g.endRowIndex; y++)
        s.cells[y] = Array.from({ length: g.endColumnIndex }, (_, x) => {
          const v = rows[y - g.startRowIndex]?.values[x]?.userEnteredValue?.stringValue ?? '';
          assert.ok(v.length <= 50000, 'cell too long');
          return v;
        });
    }
  };
  globalThis.fetch = async (url, o = {}) => {
    const u = new URL(url);
    const sheets = u.host.startsWith('sheets');
    const [, id, action] = u.pathname.match(/(?:\/files|\/spreadsheets)(?:\/([^/:]+))?(.*)$/) || [];
    const send = (x, status = 200) => new Response(JSON.stringify(x), { status });
    const body = o.body && JSON.parse(o.body);
    const f = files.get(id);
    log.push({ method: o.method || 'GET', path: u.pathname, ranges: u.searchParams.getAll('ranges'), body });
    const read = () =>
      action === '/values:batchGet'
        ? {
            valueRanges: u.searchParams.getAll('ranges').map((range) => {
              const [title, columns] = range.split('!');
              const { cells } = f.sheets.find((s) => `'${s.title}'` === title);
              assert.ok(!columns || columns === 'A:C', 'an unknown range');
              return { values: columns ? cells.map((row) => row.slice(0, 3)) : cells };
            }),
          }
        : {
            properties: { title: f.name },
            sheets: f.sheets.map(({ cells, ...p }) => ({ properties: p })),
          };
    const isAnyone = u.searchParams.has('key');
    if (!isAnyone && o.headers.Authorization !== 'Bearer valid') return send({}, 401);
    if (u.pathname.endsWith('/about')) return send({ user: { emailAddress: 'Me@X.pl' } });
    if (sheets && !id) {
      files.set(`GOOGLE-SHEET-NUMBER-${++n}`, {
        name: body.properties.title,
        sheets: body.sheets.map((s) => blank(s.properties)),
      });
      return send({ spreadsheetId: `GOOGLE-SHEET-NUMBER-${n}` });
    }
    if (!f || (isAnyone ? !f.isPublic || o.method : f.foreign))
      return send({ error: { errors: [{ reason: 'notFound' }] } }, 404);
    if (action === ':batchUpdate') {
      apply(f, body.requests);
      return send({});
    }
    return send(
      sheets
        ? read()
        : {
            name: f.name,
            trashed: !!f.trashed,
            mimeType: f.mimeType || 'application/vnd.google-apps.spreadsheet',
            capabilities: { canEdit: true, canShare: true },
          },
    );
  };
  const tab = (id, title) => files.get(id).sheets.find((s) => s.title === title).cells;
  return { files, log, tab };
}
export const drive = async () => {
  const fake = fakeDrive();
  const io = new DriveFiles({ googleClientId: '1-x' }, async () => assert.fail('should not ask'));
  io.session = { token: 'valid', until: Date.now() + 1e6 };
  io.email = 'me@x.pl';
  return { ...fake, s: new Store(io) };
};
export const H = (h) => HEAD.people.indexOf(h);

export const who = async (s, first, last = '') =>
  (await s.load()).people.find((p) => p.first_name === first && p.last_name.includes(last)).id;

/** 'id|First name|Surname|date|sex' and parent>child pairs. */
export const T = (people, links = '') =>
  cleanTree({
    people: people.map((s) => {
      const [id, first_name, last_name, birth_date = '', sex = ''] = s.split('|');
      return { id, first_name, last_name, birth_date, sex };
    }),
    parentChild: links
      .split(' ')
      .filter(Boolean)
      .map((l) => ({ parent_id: l.split('>')[0], child_id: l.split('>')[1] })),
  });
export const pairs = (...trees) =>
  matchPeople(trees.map((tree) => ({ tree })))
    .map((g) => g.join('='))
    .sort();

/** Three files that know nothing about each other: Adam is in mine and the cousin's, Ola in the cousin's and his wife's. */
export async function chain() {
  const x = await drive();
  const { s } = x;
  const make = (name, t) => s.drive.create(cleanTree({ ...t, name }));
  const mine = await make('Mine', T(['a|Ja|Lis|1979-01-01', 'b|Adam|Lis|1950-01-01'], 'b>a'));
  const cousin = await make('Cousin', T(['a|Adam|Lis|1950-01-01', 'b|Ola|Kos|1980-01-01'], 'a>b'));
  const wife = await make('Wife family', T(['a|Ewa|Kos', 'b|Ola|Kos|1980-01-01'], 'a>b'));
  const all = [mine, cousin, wife];
  await s.open(all);
  return { ...x, mine, cousin, wife, all };
}

export const readOnly = (x, id) => {
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => {
    const r = await real(u, o);
    if (!String(u).includes(`/files/${id}?`)) return r;
    const b = await r.json();
    return new Response(JSON.stringify({ ...b, capabilities: { canEdit: false, canShare: false } }), {
      status: r.status,
    });
  };
};
export const cell = (x, f, nr, h) => {
  const t = x.tab(f, 'people');
  return t.find((r) => r[0] === String(nr))?.[t[0].indexOf(h)] || '';
};

export const PIC = `data:image/jpeg;base64,${'A'.repeat(100000)}`;

export const facts = (t) => ({
  ...t,
  people: [...t.people].sort((a, b) => (a.id < b.id ? -1 : 1)),
  parentChild: t.parentChild.map((l) => `${l.parent_id}>${l.child_id}`).sort(),
  partnerships: t.partnerships.map((l) => `${[l.a_id, l.b_id].sort()} ${l.kind}`).sort(),
  accounts: t.accounts.map((a) => `${a.email} ${a.person}`).sort(),
});

export const settings = (g) => JSON.parse(g.find((r) => r[0] === 'settings')[2]);
