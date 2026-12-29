import { tr } from '../i18n/i18n.js';
import { kinOf } from '../i18n/kin-of.js';
import { parseDate } from './dates.js';
import { bySex, childWord, parentWord, partnerWord } from './kinds.js';
import { isDead } from './names.js';

const great = (times, word) => tr`great-`.repeat(Math.max(0, times)) + word;

/**
 * Relatives of a person: id → how many generations up to the common ancestor (`up`) and how many down from there (`down`).
 * `top` is the child of that ancestor who starts the given branch.
 */
function bloodRelatives(ix, me) {
  const up = new Map([[me, 0]]);
  for (const id of up.keys())
    for (const parent of ix.parents(id))
      if (!up.has(parent) && ix.parentKind(parent, id) !== 'step') up.set(parent, up.get(id) + 1);

  const out = new Map([...up].filter(([id]) => id !== me).map(([id, n]) => [id, { up: n, down: 0 }]));
  for (const [ancestor, n] of up) {
    const queue = [{ id: ancestor, down: 0 }];
    for (const { id, down, top } of queue)
      for (const child of ix.children(id)) {
        if (child === me || out.has(child) || ix.parentKind(id, child) === 'step') continue;
        const next = { id: child, down: down + 1, top: top || child };
        out.set(child, { up: n, down: next.down, top: next.top });
        queue.push(next);
      }
  }
  return out;
}

// ---- Names ----
function isHalfSibling(ix, a, b) {
  const first = ix.biological(a);
  const second = ix.biological(b);
  return first.length === 2 && second.length === 2 && first.filter((id) => second.includes(id)).length === 1;
}

function siblingWord(ix, a, b) {
  const { sex } = ix.byId.get(b);
  return isHalfSibling(ix, a, b)
    ? bySex(sex, tr`half-brother`, tr`half-sister`, tr`half-sibling`)
    : bySex(sex, tr`brother`, tr`sister`, tr`sibling`);
}

function siblingLineWord(ix, me, id, { down, top }) {
  const { sex } = ix.byId.get(id);
  const siblingSex = ix.byId.get(top).sex;
  if (down === 1) return siblingWord(ix, me, id);
  if (down === 2 && siblingSex === 'M')
    return bySex(sex, tr`nephew|brother’s son`, tr`niece|brother’s daughter`, tr`brother’s child`);
  if (down === 2 && siblingSex === 'F')
    return bySex(sex, tr`nephew|sister’s son`, tr`niece|sister’s daughter`, tr`sister’s child`);
  return kinOf(childWord(sex, down - 1), bySex(siblingSex, tr`brother`, tr`sister`, tr`sibling`));
}

function bloodWord(ix, me, id, at) {
  const { up, down } = at;
  const { sex } = ix.byId.get(id);
  if (up === 1 && !down) return parentWord(sex, ix.parentKind(id, me));
  if (!down) return great(up - 2, bySex(sex, tr`grandfather`, tr`grandmother`, tr`grandparent`));
  if (!up) return childWord(sex, down, ix.parentKind(me, id));
  if (up === 1) return siblingLineWord(ix, me, id, at);
  if (down > 1) return bySex(sex, tr`cousin`, tr`cousin|female`, tr`cousin|any sex`);
  if (up === 2) return bySex(sex, tr`uncle`, tr`aunt`, tr`uncle or aunt`);
  return great(up - 3, bySex(sex, tr`great-uncle`, tr`great-aunt`, tr`grandparent’s sibling`));
}

/** Keys are "generations up, generations down". */
const SPOUSE_OF_RELATIVE = {
  '0,1': (sex) => bySex(sex, tr`son-in-law`, tr`daughter-in-law`, ''),
  '1,1': (sex, relativeSex) =>
    bySex(
      sex,
      tr`brother-in-law`,
      relativeSex === 'M' ? tr`sister-in-law|brother’s wife` : tr`sister-in-law`,
      '',
    ),
  '1,0': (sex) => bySex(sex, tr`stepfather`, tr`stepmother`, ''),
  '2,1': (sex) => bySex(sex, tr`uncle`, tr`aunt`, ''),
};
const RELATIVE_OF_SPOUSE = {
  '1,0': (sex) => bySex(sex, tr`father-in-law`, tr`mother-in-law`, ''),
  '1,1': (sex) => bySex(sex, tr`brother-in-law`, tr`sister-in-law`, ''),
  '0,1': (sex) => bySex(sex, tr`stepson`, tr`stepdaughter`, ''),
};
const inLawWord = (words, { up, down }, ...sexes) => words[`${up},${down}`]?.(...sexes);

/** Certain only when the known parts of both dates differ: 1950 and 1950-05 do not tell. */
function diedBefore(p, q) {
  if (!isDead(p) || !isDead(q)) return isDead(p);
  const [a, b] = [p, q].map((x) => parseDate(x.death_date) || '');
  const known = Math.min(a.length, b.length);
  return a.slice(0, known) < b.slice(0, known);
}

/** What `other` is to `id`. After a death the one who lived longer is the widow or widower. */
export function coupleWord(ix, id, other) {
  const [me, p] = [ix.byId.get(id), ix.byId.get(other)];
  const kind = ix.kind(id, other);
  if (kind === 'widowed' && diedBefore(me, p))
    return bySex(p.sex, tr`widower`, tr`widow`, tr`widowed spouse`);
  if (kind === 'widowed' && diedBefore(p, me))
    return bySex(p.sex, tr`late husband`, tr`late wife`, tr`late spouse`);
  return partnerWord(p.sex, kind);
}

// ---- Captions ----
/** What others are to `me`: id → word. The closest tie wins, and people with no close tie are left out. */
export function relations(ix, me) {
  const out = new Map();
  if (!ix.byId.has(me)) return out;
  const sex = (id) => ix.byId.get(id).sex;
  const isMarried = (a, b) => ['marriage', 'widowed'].includes(ix.kind(a, b));
  const add = (id, word) => {
    if (id !== me && word && !out.has(id)) out.set(id, word);
  };

  const partners = ix.partners(me);
  const relatives = bloodRelatives(ix, me);
  for (const id of partners) add(id, coupleWord(ix, me, id));
  for (const [id, at] of relatives) add(id, bloodWord(ix, me, id, at));
  for (const id of ix.parents(me)) add(id, parentWord(sex(id), ix.parentKind(id, me)));
  for (const id of ix.children(me)) add(id, childWord(sex(id), 1, ix.parentKind(me, id)));

  const spouses = [];
  for (const [id, at] of relatives)
    for (const spouse of ix.partners(id)) {
      if (spouse === me || relatives.has(spouse)) continue;
      const own = isMarried(id, spouse) && inLawWord(SPOUSE_OF_RELATIVE, at, sex(spouse), sex(id));
      add(spouse, own || kinOf(partnerWord(sex(spouse), ix.kind(id, spouse)), out.get(id)));
      spouses.push(spouse);
    }

  for (const partner of partners) {
    const whose = partnerWord(sex(partner), ix.kind(me, partner));
    for (const [id, at] of bloodRelatives(ix, partner)) {
      const own = isMarried(me, partner) && inLawWord(RELATIVE_OF_SPOUSE, at, sex(id));
      add(id, own || kinOf(bloodWord(ix, partner, id, at), whose));
    }
  }

  for (const spouse of spouses) {
    const whose = out.get(spouse);
    for (const id of ix.parents(spouse))
      add(id, kinOf(parentWord(sex(id), ix.parentKind(id, spouse)), whose));
    for (const id of ix.children(spouse))
      add(id, kinOf(childWord(sex(id), 1, ix.parentKind(spouse, id)), whose));
    for (const id of ix.siblings(spouse)) add(id, kinOf(siblingWord(ix, spouse, id), whose));
  }
  return out;
}

/** What is written under people in a chart: relatives of `me`, and `me`, so that it is clear whose relatives they are. */
export function captionsFor(ix, me) {
  const out = relations(ix, me);
  return ix.byId.has(me) ? out.set(me, tr`me`) : out;
}
