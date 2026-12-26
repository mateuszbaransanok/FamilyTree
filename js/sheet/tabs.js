export const TABS = {
  people: { id: 101, title: 'people' },
  rels: { id: 102, title: 'relationships' },
  photos: { id: 103, title: 'photos', hidden: true },
  site: { id: 104, title: 'app_data', hidden: true },
};
/** The layout of the sheet. Raise it when a site that has not been refreshed would misread new sheets: it then refuses to open them. */
export const VERSION = 6;

export const sheetUrl = (id) => `https://docs.google.com/spreadsheets/d/${encodeURIComponent(id)}/edit`;

/** Google cuts off empty row endings, so we do the same for comparisons. */
export function trimGrid(rows) {
  const grid = rows.map((row) => {
    const cells = row.map((value) => String(value ?? ''));
    return cells.slice(0, cells.findLastIndex(Boolean) + 1);
  });
  return grid.slice(0, grid.findLastIndex((row) => row.length) + 1);
}
