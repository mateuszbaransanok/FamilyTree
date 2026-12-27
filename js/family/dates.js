import { lang } from '../i18n/i18n.js';

// The day, or the day and the month, may be missing. Sheets always get the year first: 1943-05-12.
const YEAR_FIRST = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/;
const YEAR_LAST = [/^(?:(\d{1,2})\.)?(\d{1,2})\.(\d{4})$/, /^(?:(\d{1,2})-)?(\d{1,2})-(\d{4})$/];

/** How each language shows a date. It has to be a format that parseDate reads, because fields show it too. */
const FORMATS = {
  pl: (date) => date.split('-').reverse().join('.'),
  en: (date) => date,
};

const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const twoDigits = (n) => n.padStart(2, '0');

/** Also from an unclear date typed in the sheet. */
export const yearOf = (date) => /\d{4}/.exec(date || '')?.[0] || '';

/** 1943-05-12, 1943-05 or 1943, depending on what is known, or an empty text. Returns null for anything else. */
export function parseDate(input) {
  const text = String(input || '').trim();
  if (!text) return '';
  const yearLast = YEAR_LAST.map((format) => format.exec(text)).find(Boolean);
  const parts = YEAR_FIRST.exec(text)?.slice(1) || yearLast?.slice(1).reverse();
  if (!parts) return null;
  const [year, month, day] = parts;
  if (month && (+month < 1 || +month > 12)) return null;
  if (day && (+day < 1 || +day > daysInMonth(+year, +month))) return null;
  return [year, ...[month, day].filter(Boolean).map(twoDigits)].join('-');
}

/** A date that is not clear is shown as it is in the sheet. */
export const showDate = (date) => (YEAR_FIRST.test(date || '') ? FORMATS[lang](date) : date || '');
