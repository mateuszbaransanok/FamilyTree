import { tr } from '../i18n/i18n.js';

export const COUPLE_KINDS = {
  marriage: tr`Marriage`,
  partner: tr`Partnership`,
  divorced: tr`Divorced`,
  separated: tr`Separated`,
};
/** Kinds from older sheets. A death shows from the data of the person. */
const OLD_COUPLE_KINDS = { widowed: 'marriage' };
export const coupleKind = (kind) => OLD_COUPLE_KINDS[kind] ?? kind;

export const PARENT_KINDS = {
  biological: tr`Biological`,
  adoptive: tr`Adoptive`,
  foster: tr`Foster`,
  step: tr`Step-parent`,
};
/** How many biological parents are too many: there can be one mother and one father. `sexes`: of all of them. */
export function extraBiological(sexes) {
  const count = (sex) => sexes.filter((x) => x === sex).length;
  return Math.max(0, sexes.length - 2, count('F') - 1, count('M') - 1);
}

export const kindsOf = (relation) => (relation === 'partner' ? COUPLE_KINDS : PARENT_KINDS);

export const bySex = (sex, male, female, unknown) => ({ M: male, F: female })[sex] ?? unknown;

const spouseWord = (sex) => bySex(sex, tr`husband`, tr`wife`, tr`spouse`);

/** Without a kind they only have a child together. */
export const partnerWord = (sex, kind = '') =>
  ({
    marriage: spouseWord(sex),
    '': bySex(sex, tr`child’s father`, tr`child’s mother`, tr`child’s parent`),
    partner: bySex(sex, tr`partner`, tr`partner|female`, tr`partner|any sex`),
    divorced: bySex(sex, tr`ex-husband`, tr`ex-wife`, tr`ex-spouse`),
    separated: bySex(sex, tr`ex-partner`, tr`ex-partner|female`, tr`ex-partner|any sex`),
  })[kind];

export const parentWord = (sex, kind = 'biological') =>
  ({
    biological: bySex(sex, tr`father`, tr`mother`, tr`parent`),
    adoptive: bySex(sex, tr`adoptive father`, tr`adoptive mother`, tr`adoptive parent`),
    foster: bySex(sex, tr`foster father`, tr`foster mother`, tr`foster parent`),
    step: bySex(sex, tr`stepfather`, tr`stepmother`, tr`step-parent`),
  })[kind];

const CHILD_WORDS = {
  biological: (sex) => bySex(sex, tr`son`, tr`daughter`, tr`child`),
  adoptive: (sex) => bySex(sex, tr`adopted son`, tr`adopted daughter`, tr`adopted child`),
  foster: (sex) => bySex(sex, tr`foster son`, tr`foster daughter`, tr`foster child`),
  step: (sex) => bySex(sex, tr`stepson`, tr`stepdaughter`, tr`stepchild`),
};

/** `depth`: 1 is a child, 2 a grandchild, 3 a great-grandchild. */
export function childWord(sex, depth = 1, kind = 'biological') {
  if (depth === 0) return '';
  if (depth === 1) return CHILD_WORDS[kind](sex);
  return tr`great-`.repeat(depth - 2) + bySex(sex, tr`grandson`, tr`granddaughter`, tr`grandchild`);
}
