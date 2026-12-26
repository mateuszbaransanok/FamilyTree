// Texts in the code are in English and pl.js holds their Polish translations. Users see Polish unless they choose otherwise.
// Mark a plain string with tr`…`. html`…` templates translate themselves: text between tags plus title, aria-label, placeholder and alt.
import { PL } from './pl.js';

const KEY = 'familytree-language';
const DICTIONARIES = { pl: PL };
const DEFAULT_LANG = 'pl';
const TRANSLATED_ATTRIBUTES = /\b(title|aria-label|placeholder|alt)="([^"]*)"/g;

export const LANGS = { pl: 'Polski', en: 'English' };

function savedLang() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export const lang = Object.hasOwn(LANGS, savedLang() ?? '') ? savedLang() : DEFAULT_LANG;
export const setLang = (code) => localStorage.setItem(KEY, code);

const dictionary = DICTIONARIES[lang] || {};

/** One English word can need several translations, so its key may carry a note: `cousin|female`. The note is never shown. */
const withoutNote = (text) => text.replace(/\|.*$/, '');
const translate = (text) => dictionary[text] ?? withoutNote(text);

const withPlaceholders = (strings) =>
  strings.reduce((text, part, i) => text + (i ? `{${i - 1}}` : '') + part, '');

/** Translates a text with placeholders {0}, {1}… A translation may put them in a different order. */
export function tr(strings, ...values) {
  return translate(withPlaceholders(strings)).replace(/\{(\d+)\}/g, (_, i) => values[i]);
}

/** Replaces every human-readable text in an HTML template. `fn` gets it without extra whitespace. */
export function eachText(markup, fn) {
  const replaceText = (text) => {
    const [, before, body, after] = /^(\s*)([^]*?)(\s*)$/.exec(text);
    const hasLetters = /\p{L}/u.test(body.replace(/\{\d+\}/g, ''));
    return hasLetters ? before + fn(body.replace(/\s+/g, ' ')) + after : text;
  };
  const replaceAttributes = (tag) =>
    tag.replace(TRANSLATED_ATTRIBUTES, (_, name, value) => `${name}="${replaceText(value)}"`);
  const isTagFragment = !markup.includes('<') && /^[\w-]+(="|$)/.test(markup); // such as `checked`
  if (isTagFragment) return replaceAttributes(markup);
  return markup.replace(/<[^>]*>|[^<]+/g, (part) =>
    part[0] === '<' ? replaceAttributes(part) : replaceText(part),
  );
}

const templates = new Map();

/** Template parts and the order of placeholders in the chosen language. */
export function template(strings) {
  if (!templates.has(strings)) {
    const pieces = eachText(withPlaceholders(strings), translate).split(/\{(\d+)\}/);
    templates.set(strings, {
      parts: pieces.filter((_, i) => i % 2 === 0),
      order: pieces.filter((_, i) => i % 2).map(Number),
    });
  }
  return templates.get(strings);
}
