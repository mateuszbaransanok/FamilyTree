import { isImage } from '../data/tree-format.js';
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

/** Text → [latitude, longitude], without anything else that the sheet may hold. */
const readPlaces = (places) =>
  Object.fromEntries(
    Object.entries(places || {}).filter(
      ([, at]) => Array.isArray(at) && at.length === 2 && at.every(Number.isFinite),
    ),
  );

function photoProblem({ number, kind, field, person, data }) {
  if (!person) return tr`there is no person with the id ${number || tr`(empty)`}.`;
  if (!field) return tr`unknown kind of photo “${kind}”. Possible: ${Object.values(PHOTO_KINDS).join(', ')}.`;
  return isImage(data) ? '' : tr`this photo is damaged or in an unknown format. Add it again on the site.`;
}

/** Fills in the photos of `people`. Returns the order of the photos and the rows that make none. */
function readPhotos(grid = [], people, idOf, note) {
  const rows = grid.slice(1).map((cells, i) => ({ cells, line: i + 2 }));
  const byId = new Map(people.map((p) => [p.id, p]));
  const badPhotos = [];
  const used = rows.filter(({ cells }) => cells.some(Boolean));
  for (const parts of groupBy(used, ({ cells }) => `${cells[0]} ${cells[1]}`).values()) {
    const [number, kind] = parts[0].cells;
    const field = Object.keys(PHOTO_KINDS).find((key) => PHOTO_KINDS[key] === kind);
    const person = byId.get(idOf(number));
    const data = parts
      .map(({ cells }) => cells)
      .sort(byPart(2))
      .map((cells) => cells[3] || '')
      .join('');
    const problem = photoProblem({ number, kind, field, person, data });
    if (problem) {
      note(parts[0].line, problem);
      badPhotos.push(...parts.map(({ cells }) => ({ cells, person: person?.id, field })));
    } else person[field] = data;
  }
  return { photoOrder: unique(used.map(({ cells }) => idOf(cells[0]))), badPhotos };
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
  const photos = readPhotos(grids.photos, people, idOf, noteIn(TABS.photos));
  const { parentChild, partnerships, ...relations } = readRelations(grids.rels, idOf, noteIn(TABS.rels));

  return {
    issues,
    keep: { ...keep, ...relations.keep, ...photos, saves, places: readPlaces(info.places) },
    data: { name, last, people, parentChild, partnerships, accounts },
  };
}
