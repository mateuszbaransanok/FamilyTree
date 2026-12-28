import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { fromGrids, readSettings } from '../sheet/read.js';
import { TABS, trimGrid } from '../sheet/tabs.js';
import { GoogleClient } from './client.js';
import { DRIVE_FILES, SHEET_MIME } from './drive-api.js';
import { pickSheets, preparePicker } from './picker.js';
import { appearanceRequests } from './sheet-appearance.js';
import { same, tabProperties, writeRequests } from './sheet-requests.js';

const SPREADSHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const TAB_FIELDS = 'sheetId,title,gridProperties(rowCount,columnCount)';

const spreadsheetUrl = (id) => `${SPREADSHEETS}/${encodeURIComponent(id)}`;
const newMark = () => Math.random().toString(36).slice(2, 12);
const quotedTitle = (title) => `'${title.replace(/'/g, "''")}'`;
const savesIn = ({ site }) => readSettings(site, () => {}).saves || [];

// Whose photo is in a row, which one and which part of it. The photo itself comes next, and it is what weighs so much.
const PHOTO_INDEX = { range: 'A:C', width: 3 };
const withoutPhotos = ({ photos, ...grids }) =>
  photos ? { ...grids, photos: trimGrid(photos.map((row) => row.slice(0, PHOTO_INDEX.width))) } : grids;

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
  /** The photos of each file, as they were after the last of these `saves`: { photos, saves }. */
  lastPhotos = new Map();

  /** Which places of these people have been found on the map, besides those already in the sheet. */
  foundPlaces = (people, saved) => saved;

  /** Name and permissions, without the content. `isPublic`: read as anyone with the link, so without editing. */
  async peek(id) {
    const url = `${DRIVE_FILES}/${encodeURIComponent(id)}?fields=name,trashed,mimeType,capabilities(canEdit,canShare)`;
    let isPublic = false;
    const about = await this.call(url).catch(async (error) => {
      if (!error.hidden) throw error;
      isPublic = true;
      return this.readPublic(url).catch((publicError) => {
        throw publicError.offline ? publicError : error;
      });
    });
    const { name, trashed, mimeType, capabilities } = about;
    if (trashed) throw appError(tr`This file is in the Google Drive bin.`, { missing: true, trashed: true });
    if (mimeType !== SHEET_MIME)
      throw appError(
        tr`This file is not a Google Sheet. Open the Excel file in Google Sheets and choose File > Save as Google Sheets.`,
        { missing: true, invalid: true },
      );
    return {
      id,
      name,
      isPublic,
      canEdit: !isPublic && capabilities.canEdit,
      canShare: !isPublic && capabilities.canShare,
    };
  }

  /** `onAbout` gets the name and permissions as soon as they are known. */
  async read(id, onAbout = () => {}) {
    const url = spreadsheetUrl(id);
    const structureUrl = `${url}?fields=properties.title,sheets.properties(${TAB_FIELDS})`;
    const structure = this.call(structureUrl);
    structure.catch(() => {}); // peek explains better what is wrong with the file, so its error goes first
    const about = await this.peek(id);
    onAbout(about);
    const { canEdit, canShare, isPublic } = about;
    const { properties, sheets } = await (isPublic ? this.readPublic(structureUrl) : structure);
    const tabs = findTabs(sheets.map((s) => s.properties));
    const grids =
      (await this.readChanged(id, tabs, isPublic)) || (await this.readGrids(id, tabs, { isPublic }));
    const { data, issues, keep } = fromGrids(grids, id, properties.title);
    this.lastRead.set(id, { grids, keep, tabs });
    this.lastPhotos.set(id, { photos: grids.photos, saves: keep.saves });
    return { data, issues, canEdit, canShare, isPublic, saves: keep.saves, places: keep.places };
  }

  /**
   * Everything but the photos, which stay as they were read before. Null when they may have changed: every save from the
   * site leaves its mark, and photos added or removed by hand change the index.
   */
  async readChanged(id, tabs, isPublic) {
    const known = this.lastPhotos.get(id);
    if (!known?.saves.length) return null;
    const grids = await this.readGrids(id, tabs, { isPublic, isLight: true });
    const isSame = same(savesIn(grids), known.saves) && same(grids.photos, withoutPhotos(known).photos);
    return isSame ? { ...grids, photos: known.photos } : null;
  }

  /** What the tabs contain: { people: rows, … }. `isLight`: of the photos only the index. */
  async readGrids(id, tabs, { isPublic = false, isLight = false } = {}) {
    const rangeOf = ([key, { title }]) =>
      quotedTitle(title) + (isLight && key === 'photos' ? `!${PHOTO_INDEX.range}` : '');
    const ranges = Object.entries(tabs).map((tab) => `ranges=${encodeURIComponent(rangeOf(tab))}`);
    const url = `${spreadsheetUrl(id)}/values:batchGet?${ranges.join('&')}`;
    const { valueRanges } = await (isPublic ? this.readPublic(url) : this.call(url));
    return Object.fromEntries(
      Object.keys(tabs).map((key, i) => [key, trimGrid(valueRanges[i].values || [])]),
    );
  }

  /**
   * Stops a save when someone has changed the sheet since it was read. Photos are too heavy to read again, but a save
   * from the site also leaves its mark in `app_data`, and their index tells about most changes made by hand.
   */
  async checkUnchanged(id, { grids, tabs }) {
    const now = await this.readGrids(id, tabs, { isLight: true });
    const before = withoutPhotos(grids);
    if (Object.keys(tabs).some((key) => !same(now[key], before[key])))
      throw appError(tr`Someone else is saving to the same file right now. Try again in a moment.`, {
        isOutdated: true,
      });
  }

  /**
   * In a single request: either everything is saved or nothing. When no answer comes, the sheet itself says which.
   * An error with a `mark` means that it is still not certain: the mark may turn up in `saves` of a later read.
   */
  async write(id, tree) {
    if (!this.lastRead.has(id)) await this.read(id);
    const { keep, ...read } = this.lastRead.get(id);
    const places = this.foundPlaces(tree.people, keep.places);
    const mark = newMark();
    const { requests, grids } = writeRequests(tree, { ...read, keep: { ...keep, places } }, mark);
    this.lastRead.delete(id); // the next save starts with a fresh read anyway
    if (!requests.length) return;
    if (!read.isNew) await this.checkUnchanged(id, read);
    try {
      await this.batchUpdate(id, requests);
    } catch (error) {
      if (!error.offline) throw error;
      const saves = await this.readSaves(id, read.tabs).catch(() => []);
      if (!saves.includes(mark)) throw Object.assign(error, { mark });
    }
    this.lastPhotos.set(id, { photos: grids.photos, saves: savesIn(grids) });
  }

  async readSaves(id, tabs) {
    return savesIn(await this.readGrids(id, { site: tabs.site || TABS.site }));
  }

  async create(tree) {
    const tabs = Object.fromEntries(Object.keys(TABS).map((key) => [key, tabProperties(key)]));
    const { spreadsheetId: id } = await this.send('POST', `${SPREADSHEETS}?fields=spreadsheetId`, {
      properties: { title: tree.name, locale: 'pl_PL' },
      sheets: Object.values(tabs).map((properties, index) => ({ properties: { ...properties, index } })),
    });
    this.lastRead.set(id, { grids: {}, keep: {}, tabs, isNew: true });
    await this.write(id, tree);
    // Only the owner decides who else sees the family. Without this every editor could pass the access on.
    await this.send('PATCH', `${DRIVE_FILES}/${encodeURIComponent(id)}?fields=id`, {
      writersCanShare: false,
    }).catch((error) => console.warn(error));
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
