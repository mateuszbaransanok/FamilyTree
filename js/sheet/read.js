import { tr } from '../i18n/i18n.js';
import { groupBy, unique } from '../lib/collections.js';
import { PHOTO_KINDS } from './columns.js';
import { parseNumber, readPeople } from './read-people.js';
import { readRelations } from './read-relations.js';
import { TABS, VERSION } from './tabs.js';

const byPart = (index) => (a, b) => a[index] - b[index];

export function readSettings(grid = [], note) {
  const text = grid
    .slice(1)
    .filter((row) => row[0] === 'settings')
    .sort(byPart(1))
    .map((row) => row[2] || '')
    .join('');
  if (!text) return {};
  try {
    return JSON.parse(text) || {};
  } catch {
    note(1, tr`the hidden site data (${'settings'}) is damaged.`);
    return {};
  }
}

function readPhotos(grid = [], people, idOf) {
  const rows = grid.slice(1);
  const byId = new Map(people.map((p) => [p.id, p]));
  for (const parts of groupBy(rows, (row) => `${row[0]} ${row[1]}`).values()) {
    const [number, kind] = parts[0];
    const person = byId.get(idOf(number));
    const field = kind === PHOTO_KINDS.grave_photo ? 'grave_photo' : 'photo';
    if (person)
      person[field] = parts
        .sort(byPart(2))
        .map((row) => row[3] || '')
        .join('');
  }
  return unique(rows.map((row) => idOf(row[0])));
}

/** The sheet may have been edited by hand. `issues`: what the site did not understand and in which row. */
export function fromGrids(grids, file, name) {
  const issues = [];
  const noteIn = (tab) => (row, text) => issues.push({ tab: tab.title, row, text });
  const info = readSettings(grids.site, noteIn(TABS.site));
  if (info.format > VERSION)
    throw new Error(tr`This sheet was saved by a newer version of the site. Refresh the page and try again.`);

  const saves = Array.isArray(info.saves) ? info.saves.map(String) : [];
  const { people, accounts, last, keep } = readPeople(
    grids.people || [],
    file,
    parseNumber(info.last) ?? 0, // a damaged one would give several people the same number
    noteIn(TABS.people),
  );
  const ids = new Map([...keep.numbers].map(([id, number]) => [number, id]));
  const idOf = (number) => ids.get(parseNumber(number));
  const photoOrder = readPhotos(grids.photos, people, idOf);
  const { parentChild, partnerships, ...relations } = readRelations(grids.rels, idOf, noteIn(TABS.rels));

  return {
    issues,
    keep: { ...keep, ...relations.keep, photoOrder, saves },
    data: { name, last, people, parentChild, partnerships, accounts },
  };
}
