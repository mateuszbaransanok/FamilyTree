const ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const DAY_FIRST = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/;

const daysInMonth = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const twoDigits = (n) => n.padStart(2, '0');

/** Also from an incomplete date typed in the sheet. */
export const yearOf = (date) => /\d{4}/.exec(date || '')?.[0] || '';

/** A full day as 1943-05-12, or an empty text. Returns null for anything else, e.g. a year alone. */
export function parseDate(input) {
  const text = String(input || '').trim();
  if (!text) return '';
  const [year, month, day] = ISO.exec(text)?.slice(1) || DAY_FIRST.exec(text)?.slice(1).reverse() || [];
  if (!year || +month < 1 || +month > 12 || +day < 1 || +day > daysInMonth(+year, +month)) return null;
  return [year, twoDigits(month), twoDigits(day)].join('-');
}

/** An incomplete date from the sheet is shown as it is. */
export const showDate = (date) => (ISO.test(date || '') ? date.split('-').reverse().join('.') : date || '');
