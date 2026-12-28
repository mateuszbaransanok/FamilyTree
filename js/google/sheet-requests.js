import { HEAD, arrangeColumns, columnMoves } from '../sheet/columns.js';
import { TABS } from '../sheet/tabs.js';
import { toGrids } from '../sheet/write.js';

const SPARE_ROWS = 100;
const MAX_SAVES = 10; // marks kept in the sheet, so that a few saves by others do not push mine out
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const tabProperties = (key, { rowCount = 200, columnCount = HEAD[key].length } = {}) => ({
  sheetId: TABS[key].id,
  title: TABS[key].title,
  hidden: !!TABS[key].hidden,
  gridProperties: { rowCount, columnCount },
});

const widthOf = (key, rows) => Math.max(HEAD[key].length, ...rows.map((row) => row.length));

const resize = (sheetId, gridProperties) => ({
  updateSheetProperties: {
    properties: { sheetId, gridProperties },
    fields: Object.keys(gridProperties)
      .map((name) => `gridProperties.${name}`)
      .join(','),
  },
});

/** Room for everything written below. */
function growRequests(key, tab, needed) {
  const size = { rowCount: needed.rows + SPARE_ROWS, columnCount: needed.columns };
  if (!tab) return [{ addSheet: { properties: tabProperties(key, size) } }];
  const { rowCount, columnCount } = tab.gridProperties;
  if (needed.rows <= rowCount && needed.columns <= columnCount) return [];
  return [
    resize(tab.sheetId, {
      rowCount: Math.max(rowCount, size.rowCount),
      columnCount: Math.max(columnCount, size.columnCount),
    }),
  ];
}

/** Cuts off the empty columns on the right. Runs last, when nothing is left in them. */
function trimRequests(key, tab, rows, widest = 0) {
  const columnCount = widthOf(key, rows);
  const current = Math.max(tab?.gridProperties.columnCount || 0, widest);
  return current > columnCount ? [resize(tab?.sheetId ?? TABS[key].id, { columnCount })] : [];
}

/** Added columns push the others aside together with their width, drop-down lists and colours. */
const moveRequests = (keep, sheetId) =>
  columnMoves(keep, arrangeColumns(keep)).map(({ from, to }) => ({
    moveDimension: {
      source: { sheetId, dimension: 'COLUMNS', startIndex: from, endIndex: from + 1 },
      destinationIndex: to,
    },
  }));

/** Text stored as text: Google will not turn it into a number, a date or a formula. */
const cellOf = (value) => (value ? { userEnteredValue: { stringValue: value } } : {});

/** Photos are the heaviest tab, so its unchanged beginning is skipped. */
function unchangedRows(rows, old) {
  const changed = rows.findIndex((row, i) => !same(row, old[i]));
  return changed < 0 ? rows.length : changed;
}

function cellsRequest(key, sheetId, rows, old, { rows: endRowIndex, columns: endColumnIndex }) {
  const start = key === 'photos' ? unchangedRows(rows, old) : 0;
  return {
    updateCells: {
      range: { sheetId, startRowIndex: start, endRowIndex, startColumnIndex: 0, endColumnIndex },
      fields: 'userEnteredValue',
      rows: rows.slice(start).map((row) => ({ values: row.map(cellOf) })),
    },
  };
}

/**
 * Only the tabs that changed or have spare columns. `mark`: left in the sheet together with the changes, see siteGrid.
 * Returns also `grids`: what the tabs will contain then.
 */
export function writeRequests(tree, { grids, keep, tabs }, mark) {
  const plain = toGrids(tree, keep);
  const isChanged = Object.keys(TABS).some((key) => !same(plain[key], grids[key] || []));
  const saves = [...(keep.saves || []), mark].slice(-MAX_SAVES);
  const next = isChanged ? toGrids(tree, { ...keep, saves }) : plain;
  const requests = Object.keys(TABS).flatMap((key) => {
    const rows = next[key];
    const old = grids[key] || [];
    const tab = tabs[key];
    if (tab && same(rows, old)) return trimRequests(key, tab, rows);
    const sheetId = tab?.sheetId ?? TABS[key].id;
    const needed = {
      rows: Math.max(rows.length, old.length),
      columns: widthOf(key, [...rows, ...old]),
    };
    return [
      ...growRequests(key, tab, needed),
      ...(key === 'people' ? moveRequests(keep, sheetId) : []),
      cellsRequest(key, sheetId, rows, old, needed),
      ...trimRequests(key, tab, rows, needed.columns),
    ];
  });
  return { requests, grids: next };
}
