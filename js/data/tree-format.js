import { COUPLE_KINDS, PARENT_KINDS, coupleKind } from '../family/kinds.js';
import { isDead } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { PHOTO_FIELDS, TEXT_FIELDS, equal, gravePinOf, gravePinPatch } from './fields.js';

const LISTS = ['people', 'parentChild', 'partnerships', 'accounts'];
/** Of a note written on the site. A sheet may hold a longer one, which is never cut. */
export const MAX_TEXT = 4000;

export const joinNotes = (a, b) => (!a || !b || equal('bio', a, b) ? a || b : `${a}\n\n${b}`);

const textOf = (value) => (typeof value === 'string' ? value : '');
const isId = (value) => typeof value === 'string' && /^[\w-]{1,80}$/.test(value);
/** Also checks that the text can be decoded, because one damaged photo must not stop the whole tree. */
export function isImage(value) {
  const [, body, padding] =
    (typeof value === 'string' &&
      /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+)(={0,2})$/.exec(value)) ||
    [];
  if (!body) return false;
  return padding ? (body.length + padding.length) % 4 === 0 : body.length % 4 !== 1;
}

/** A person's ID on screen is their number and sheet, e.g. n12-SHEET. The sheet holds just the number. */
export const personId = (number, file) => `n${number}-${file}`;
export const numberOf = (id) => {
  const match = /^n(\d{1,9})-.+$/.exec(id);
  return match ? +match[1] : undefined;
};

export const emptyTree = (name) => ({
  name,
  last: 0,
  ...Object.fromEntries(LISTS.map((k) => [k, []])),
});

/** Every field is present, and those with unusable values are empty. */
export function cleanPerson(p) {
  return {
    id: p.id,
    ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, textOf(p[k])])),
    ...Object.fromEntries(PHOTO_FIELDS.map((k) => [k, isImage(p[k]) ? p[k] : ''])),
    sex: ['M', 'F'].includes(p.sex) ? p.sex : '',
    deceased: isDead(p),
    ...gravePinPatch(gravePinOf(p)),
  };
}

export function cleanTree(raw) {
  const list = (k) => (Array.isArray(raw[k]) ? raw[k].filter((x) => x && typeof x === 'object') : []);
  const people = new Map(
    list('people')
      .filter((p) => isId(p.id))
      .map((p) => [p.id, cleanPerson(p)]),
  );
  return {
    name: textOf(raw.name).slice(0, 80) || tr`Tree`,
    last: Number.isInteger(raw.last) && raw.last > 0 ? raw.last : 0,
    people: [...people.values()],
    parentChild: list('parentChild')
      .filter((l) => people.has(l.parent_id) && people.has(l.child_id))
      .map((l) => ({
        parent_id: l.parent_id,
        child_id: l.child_id,
        kind: Object.hasOwn(PARENT_KINDS, l.kind || '') ? l.kind : 'biological',
      })),
    partnerships: list('partnerships')
      .filter(
        (l) => people.has(l.a_id) && people.has(l.b_id) && Object.hasOwn(COUPLE_KINDS, coupleKind(l.kind)),
      )
      .map((l) => ({ a_id: l.a_id, b_id: l.b_id, kind: coupleKind(l.kind) })),
    accounts: list('accounts')
      .filter((a) => people.has(a.person) && textOf(a.email))
      .map((a) => ({ email: a.email.toLowerCase(), person: a.person })),
  };
}
