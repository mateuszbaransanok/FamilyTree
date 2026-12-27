// "1 year", "2 years": Polish has more forms, and a different one for fractions.
import { lang } from './i18n.js';

const FORMS = {
  pl: { one: 'rok', few: 'lata', many: 'lat', other: 'roku' },
  en: { one: 'year', other: 'years' },
};
const rules = new Intl.PluralRules(lang);

/** With at most one digit after the point. */
export const number = (value) => value.toLocaleString(lang, { maximumFractionDigits: 1 });

export function years(value) {
  const rounded = Math.round(value * 10) / 10;
  return `${number(rounded)} ${FORMS[lang][rules.select(rounded)]}`;
}
