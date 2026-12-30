import { lang } from '../i18n/i18n.js';

// The day, or the day and the month, may be missing. Sheets always get the year first: 1943-05-12.
const YEAR_FIRST = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/;
const YEAR_LAST = [/^(?:(\d{1,2})\.)?(\d{1,2})\.(\d{4})$/, /^(?:(\d{1,2})-)?(\d{1,2})-(\d{4})$/];

/** A year known only roughly, however it was typed. Sheets always get "ca. 1890". */
const ROUGH_YEAR = /^(?:(?:ok|ca|c|abt)\.?|około|circa|about|~)\s*(\d{4})$/i;
const ROUGH = 'ca. ';
const ROUGHLY = { pl: 'ok. ', en: ROUGH };

/** How each language shows a date. It has to be a format that parseDate reads, because fields show it too. */
const FORMATS = {
  pl: (date) => date.split('-').reverse().join('.'),
  en: (date) => date,
};

const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
export const twoDigits = (n) => String(n).padStart(2, '0');

/** Also from an unclear date typed in the sheet. */
export const yearOf = (date) => /\d{4}/.exec(date || '')?.[0] || '';

function read(text) {
  if (!text) return '';
  const yearLast = YEAR_LAST.map((format) => format.exec(text)).find(Boolean);
  const parts = YEAR_FIRST.exec(text)?.slice(1) || yearLast?.slice(1).reverse();
  if (!parts) return null;
  const [year, month, day] = parts;
  if (month && (+month < 1 || +month > 12)) return null;
  if (day && (+day < 1 || +day > daysInMonth(+year, +month))) return null;
  return [year, ...[month, day].filter(Boolean).map(twoDigits)].join('-');
}

/** Every change reads the dates of the whole family many times, so each one is worked out once. */
const known = new Map();

/** 1943-05-12, 1943-05 or 1943, depending on what is known, or an empty text. Returns null for anything else. */
export function parseDate(input) {
  const text = String(input || '').trim();
  if (!known.has(text)) known.set(text, read(text));
  return known.get(text);
}

/** Certain only when the known parts differ: 1950 and 1950-05 do not tell. */
export function isEarlier(date, than) {
  const [a, b] = [parseDate(date), parseDate(than)];
  if (!a || !b) return false;
  const length = Math.min(a.length, b.length);
  return a.slice(0, length) < b.slice(0, length);
}

/** Like parseDate, but also "ca. 1890" for a year known only roughly. */
export function readDate(input) {
  const [, year] = ROUGH_YEAR.exec(String(input || '').trim()) || [];
  return year ? ROUGH + year : parseDate(input);
}

/** A date that is not clear is shown as it is in the sheet. */
export function showDate(date) {
  const [, year] = ROUGH_YEAR.exec(date || '') || [];
  if (year) return ROUGHLY[lang] + year;
  return YEAR_FIRST.test(date || '') ? FORMATS[lang](date) : date || '';
}
