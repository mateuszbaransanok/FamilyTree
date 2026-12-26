// A suggestion for the form, always possible to change. Without a good reason it is empty.
import { unique } from '../lib/collections.js';
import { fold } from '../lib/text.js';

/** Names that break the rule "a woman's name ends in -a". */
const MEN = new Set([
  'barnaba',
  'bonawentura',
  'danila',
  'dyzma',
  'elia',
  'ilia',
  'jarema',
  'jona',
  'joshua',
  'juda',
  'kosma',
  'kuba',
  'luca',
  'mikola',
  'misza',
  'mustafa',
  'mykola',
  'nikita',
  'sasza',
  'seba',
  'zawisza',
]);
const WOMEN = new Set([
  'abigail',
  'agnes',
  'alice',
  'ann',
  'anne',
  'astrid',
  'beatrice',
  'beatrycze',
  'brigitte',
  'carmen',
  'caroline',
  'catherine',
  'charlotte',
  'chloe',
  'christine',
  'claire',
  'doris',
  'dolores',
  'edith',
  'elisabeth',
  'elizabeth',
  'emily',
  'esther',
  'eunice',
  'grace',
  'hannah',
  'helen',
  'ines',
  'inez',
  'ingrid',
  'irene',
  'iris',
  'isabel',
  'jane',
  'jennifer',
  'judith',
  'karen',
  'karin',
  'karmen',
  'kate',
  'katherine',
  'louise',
  'margaret',
  'marie',
  'marion',
  'mary',
  'mercedes',
  'michelle',
  'miriam',
  'monique',
  'nel',
  'nicole',
  'nicol',
  'noemi',
  'olive',
  'rachel',
  'rebekah',
  'ruth',
  'rut',
  'sarah',
  'sophie',
  'susan',
  'sylvie',
  'tess',
  'vivian',
  'vivien',
  'yvonne',
  'zoe',
]);

const firstWord = (name) => fold(name).split(' ')[0];

function sexInFamily(name, people) {
  const sexes = unique(people.filter((p) => p.sex && firstWord(p.first_name) === name).map((p) => p.sex));
  return sexes.length === 1 ? sexes[0] : '';
}

function sexFromSurname(surname) {
  if (/(s|c|dz)ka$/.test(surname)) return 'F';
  return /(s|c|dz)ki$/.test(surname) ? 'M' : '';
}

/** A foreign name in -e may belong to anyone. */
function sexFromEnding(name) {
  if (name.endsWith('a')) return 'F';
  return name.length < 3 || name.endsWith('e') ? '' : 'M';
}

/** F, M or an empty text. The same first name already in the family is the best hint. */
export function guessSex({ first_name, last_name }, people = []) {
  const name = firstWord(first_name);
  if (!name) return '';
  if (MEN.has(name)) return 'M';
  if (WOMEN.has(name)) return 'F';
  return sexInFamily(name, people) || sexFromSurname(fold(last_name)) || sexFromEnding(name);
}
