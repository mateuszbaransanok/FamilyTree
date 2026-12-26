import { COUPLE_KINDS, PARENT_KINDS } from '../family/kinds.js';
import { tr } from '../i18n/i18n.js';
import { HEAD, RELATIONS, SEX_NAMES } from '../sheet/columns.js';
import { TABS } from '../sheet/tabs.js';

const HEADER_COLOR = { red: 0.87, green: 0.92, blue: 0.9 };
const ERROR_COLOR = { red: 0.96, green: 0.79, blue: 0.77 };
const COUPLES = Object.keys(COUPLE_KINDS);
const PARENTS = Object.keys(PARENT_KINDS);

const { people, rels, photos, site } = TABS;

const columnWidth = (sheetId, startIndex, endIndex, pixelSize) => ({
  updateDimensionProperties: {
    range: { sheetId, dimension: 'COLUMNS', startIndex, endIndex },
    properties: { pixelSize },
    fields: 'pixelSize',
  },
});

const choiceList = (sheetId, column, values) => ({
  setDataValidation: {
    range: { sheetId, startRowIndex: 1, startColumnIndex: column, endColumnIndex: column + 1 },
    rule: {
      condition: {
        type: 'ONE_OF_LIST',
        values: values.map((userEnteredValue) => ({ userEnteredValue })),
      },
      strict: false,
      showCustomUi: true,
    },
  },
});

const editWarning = (range, description) => ({
  addProtectedRange: { protectedRange: { range, description, warningOnly: true } },
});

function tableRequests(sheetId) {
  const headerRow = { sheetId, startRowIndex: 0, endRowIndex: 1 };
  return [
    {
      repeatCell: {
        range: { sheetId },
        cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
        fields: 'userEnteredFormat.numberFormat',
      },
    },
    {
      repeatCell: {
        range: headerRow,
        cell: { userEnteredFormat: { backgroundColor: HEADER_COLOR, textFormat: { bold: true } } },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
        fields: 'gridProperties.frozenRowCount',
      },
    },
    editWarning(headerRow, tr`The site recognises columns by their headers`),
  ];
}

/** In red: a type that does not fit the relationship. No functions or commas, as those depend on the sheet's language. */
function mismatchedTypeRequest() {
  const isAny = (kinds) => kinds.map((kind) => `($D2="${kind}")`).join('+');
  const formula = `=($B2="couple")*(${isAny(PARENTS)})+($B2="parent")*(${isAny(COUPLES)})>0`;
  return {
    addConditionalFormatRule: {
      index: 0,
      rule: {
        ranges: [{ sheetId: rels.id, startRowIndex: 1, startColumnIndex: 3, endColumnIndex: 4 }],
        booleanRule: {
          condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: formula }] },
          format: { backgroundColor: ERROR_COLOR },
        },
      },
    },
  };
}

/** Separate groups, so that rejecting one does not undo the other. */
export function appearanceRequests() {
  const basics = [
    ...tableRequests(people.id),
    ...tableRequests(rels.id),
    columnWidth(people.id, 0, 1, 60),
    columnWidth(rels.id, 0, HEAD.rels.length, 140),
    choiceList(people.id, HEAD.people.indexOf('sex'), Object.values(SEX_NAMES)),
    choiceList(rels.id, HEAD.rels.indexOf('relation'), RELATIONS),
    choiceList(rels.id, HEAD.rels.indexOf('type'), [...PARENTS, ...COUPLES]),
    ...[photos, site].map(({ id }) => editWarning({ sheetId: id }, tr`Site data`)),
  ];
  return [basics, [mismatchedTypeRequest()]];
}
