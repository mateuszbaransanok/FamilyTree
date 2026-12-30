import { readDate } from '../family/dates.js';
import { gravePinPatch, isBlank, parsePin } from '../data/fields.js';
import { personId } from '../data/tree-format.js';
import { tr } from '../i18n/i18n.js';
import { appError } from '../lib/errors.js';
import { clean, isEmail, lower } from '../lib/text.js';
import { DEAD_WITHOUT_DATE, HEAD, SEX, TEXT_COLUMNS, isPeopleColumn } from './columns.js';

const REQUIRED = ['first_name', 'last_name'];

export const parseNumber = (value) => (/^\d{1,9}$/.test(clean(value)) ? Number(value) : null);

function readHeader([head = [], ...rows], note) {
  const width = Math.max(head.length, ...rows.map((row) => row.length));
  const header = Array.from({ length: width }, (_, i) => head[i] ?? '');
  const names = header.map(lower);
  const missing = HEAD.people.filter((name) => !names.includes(name));
  const required = missing.filter((name) => REQUIRED.includes(name));
  if (required.length)
    throw appError(
      tr`This is not a tree sheet: the first row of the people tab is missing the ${required.length > 1 ? tr`columns` : tr`column`} ${required.join(tr` and `)}.`,
      { missing: true, invalid: true },
    );
  if (missing.length)
    note(
      1,
      tr`missing columns: ${missing.join(', ')}. They will come back the next time you save on the site.`,
    );
  return { header, cell: (row, name) => clean(row[names.indexOf(name)]) };
}

/** New numbers start after all known ones, so that an added person does not inherit the data of someone removed. */
function assignNumbers(entries, lastKnown, note) {
  const byNumber = new Map();
  for (const entry of entries) {
    const number = parseNumber(entry.id);
    if (number !== null && !byNumber.has(number)) {
      entry.number = number;
      byNumber.set(number, entry);
    } else if (number !== null)
      note(
        entry.line,
        tr`the id ${entry.id} is already used in row ${byNumber.get(number).line}, so the person will get a new one.`,
      );
    else if (entry.id)
      note(entry.line, tr`the id “${entry.id}” is not a number, so the person will get a new one.`);
  }
  let last = Math.max(0, lastKnown, ...byNumber.keys());
  for (const entry of entries) entry.number ??= ++last;
  return last;
}

function readDates(cell, person, note) {
  for (const column of ['birth_date', 'death_date']) {
    const raw = cell(column);
    if (column === 'death_date' && raw === DEAD_WITHOUT_DATE) {
      person.deceased = true;
      continue;
    }
    const date = readDate(raw);
    person[column] = date ?? raw;
    if (date === null)
      note(
        tr`the date “${raw}” in ${column} is not clear. Enter e.g. 1943-05-12, 1943-05, 1943 or ca. 1943. It stays as it is until you correct it.`,
      );
  }
}

function readSex(cell, person, reject) {
  const raw = lower(cell('sex'));
  if (!raw) return;
  if (Object.hasOwn(SEX, raw)) person.sex = SEX[raw];
  else reject('sex', tr`the sex “${raw}” is not clear. Enter male or female.`);
}

function readGravePin(cell, person, reject) {
  const raw = cell('grave_gps');
  const at = parsePin(raw);
  if (at) Object.assign(person, gravePinPatch(at));
  else if (raw) reject('grave_gps', tr`the location “${raw}” is not clear. Enter e.g. 51.1079, 17.0385.`);
}

function readAccount(cell, person, accounts, reject) {
  const email = lower(cell('email'));
  if (!email) return;
  if (!isEmail(email)) reject('email', tr`“${email}” does not look like an e-mail address.`);
  else if (accounts.some((a) => a.email === email))
    reject('email', tr`the address ${email} already belongs to another person.`);
  else accounts.push({ email, person: person.id });
}

export function readPeople(grid, file, lastKnown, note) {
  const { header, cell } = readHeader(grid, note);
  const entries = grid
    .slice(1)
    .map((row, i) => ({ row, line: i + 2, id: cell(row, 'id') }))
    .filter(({ row }) => row.some(clean));
  const last = assignNumbers(entries, lastKnown, note);

  const accounts = [];
  const unread = new Map();
  const people = entries.map(({ row, line, number }) => {
    const person = { id: personId(number, file) };
    const kept = new Map();
    const value = (column) => cell(row, column);
    const reject = (column, text) => {
      kept.set(column, value(column));
      note(line, text);
    };
    header.forEach((name, i) => {
      if (!isPeopleColumn(name) && row[i]) kept.set(i, row[i]);
    });
    for (const [field, column] of Object.entries(TEXT_COLUMNS)) person[field] = value(column);
    readSex(value, person, reject);
    readDates(value, person, (text) => note(line, text));
    readGravePin(value, person, reject);
    readAccount(value, person, accounts, reject);
    if (isBlank(person) && !kept.size) note(line, tr`nothing is known about this person.`);
    if (kept.size) unread.set(person.id, kept);
    return person;
  });
  const numbers = new Map(people.map((p, i) => [p.id, entries[i].number]));
  return { people, accounts, last, keep: { header, unread, numbers } };
}
