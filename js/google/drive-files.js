import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { fromGrids } from '../sheet/read.js';
import { TABS, trimGrid } from '../sheet/tabs.js';
import { GoogleClient } from './client.js';
import { DRIVE_FILES, SHEET_MIME } from './drive-api.js';
import { pickSheets, preparePicker } from './picker.js';
import { appearanceRequests } from './sheet-appearance.js';
import { tabProperties, writeRequests } from './sheet-requests.js';

const SPREADSHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const TAB_FIELDS = 'sheetId,title,gridProperties(rowCount,columnCount)';

const spreadsheetUrl = (id) => `${SPREADSHEETS}/${encodeURIComponent(id)}`;
const quotedTitle = (title) => `'${title.replace(/'/g, "''")}'`;

/** Tabs are recognised by number, because someone may have renamed them. A sheet converted from Excel has other numbers but the same names. */
function findTabs(sheets) {
  const tabs = {};
  for (const [key, { id, title }] of Object.entries(TABS)) {
    const tab = sheets.find((s) => s.sheetId === id || s.title === title);
    if (tab) tabs[key] = tab;
  }
  if (tabs.people) return tabs;
  const titles = sheets.slice(0, 5).map((s) => s.title);
  throw appError(
    tr`This is not a tree sheet: the people tab is missing. It contains: ${titles.join(', ')}${sheets.length > 5 ? '…' : ''}.`,
    { missing: true, invalid: true },
  );
}

export class DriveFiles extends GoogleClient {
  lastRead = new Map();

  /** Name and permissions, without the content. */
  async peek(id) {
    const { name, trashed, mimeType, capabilities } = await this.call(
      `${DRIVE_FILES}/${encodeURIComponent(id)}?fields=name,trashed,mimeType,capabilities(canEdit,canShare)`,
    );
    if (trashed) throw appError(tr`This file is in the Google Drive bin.`, { missing: true, trashed: true });
    if (mimeType !== SHEET_MIME)
      throw appError(
        tr`This file is not a Google Sheet. Open the Excel file in Google Sheets and choose File > Save as Google Sheets.`,
        { missing: true, invalid: true },
      );
    return { id, name, canEdit: capabilities.canEdit, canShare: capabilities.canShare };
  }

  /** `onAbout` gets the name and permissions as soon as they are known. */
  async read(id, onAbout = () => {}) {
    const url = spreadsheetUrl(id);
    const structure = this.call(`${url}?fields=properties.title,sheets.properties(${TAB_FIELDS})`);
    structure.catch(() => {}); // peek explains better what is wrong with the file, so its error goes first
    const about = await this.peek(id);
    onAbout(about);
    const { canEdit, canShare } = about;
    const { properties, sheets } = await structure;
    const tabs = findTabs(sheets.map((s) => s.properties));
    const ranges = Object.values(tabs).map((t) => `ranges=${encodeURIComponent(quotedTitle(t.title))}`);
    const { valueRanges } = await this.call(`${url}/values:batchGet?${ranges.join('&')}`);
    const grids = Object.fromEntries(
      Object.keys(tabs).map((key, i) => [key, trimGrid(valueRanges[i].values || [])]),
    );
    const { data, issues, keep } = fromGrids(grids, id, properties.title);
    this.lastRead.set(id, { grids, keep, tabs });
    return { data, issues, canEdit, canShare };
  }

  /** In a single request: either everything is saved or nothing. */
  async write(id, tree) {
    if (!this.lastRead.has(id)) await this.read(id);
    const requests = writeRequests(tree, this.lastRead.get(id));
    this.lastRead.delete(id); // the next save starts with a fresh read anyway
    if (requests.length) await this.batchUpdate(id, requests);
  }

  async create(tree) {
    const tabs = Object.fromEntries(Object.keys(TABS).map((key) => [key, tabProperties(key)]));
    const { spreadsheetId: id } = await this.send('POST', `${SPREADSHEETS}?fields=spreadsheetId`, {
      properties: { title: tree.name, locale: 'pl_PL' },
      sheets: Object.values(tabs).map((properties, index) => ({ properties: { ...properties, index } })),
    });
    this.lastRead.set(id, { grids: {}, keep: {}, tabs });
    await this.write(id, tree);
    // The appearance is an extra: if it fails, the tree still works.
    for (const requests of appearanceRequests())
      await this.batchUpdate(id, requests).catch((error) => console.warn(error));
    return id;
  }

  batchUpdate(id, requests) {
    return this.send('POST', `${spreadsheetUrl(id)}:batchUpdate?fields=spreadsheetId`, { requests });
  }

  preparePicker() {
    return preparePicker();
  }

  async pick(only = []) {
    await this.ensureSession();
    return pickSheets(this.config, this.session.token, only);
  }
}
