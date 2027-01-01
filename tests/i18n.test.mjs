// Every text in the code has a Polish translation, and no new text can slip past the dictionary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { literals } from './helpers/literals.js';
import { eachText, tr } from '../js/i18n/i18n.js';
import { PL } from '../js/i18n/pl.js';

const POLISH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ„]/;
// Names of keys and selectors.
const ACCEPTED = {
  'tree/tree-view.js': ['Enter'],
  'picture/canvas.js': ["'Bricolage Grotesque', system-ui, sans-serif"],
  'app/preferences.js': ['Escape', '.lang summary'],
  'app/shell.js': ['.toolbar output'],
  'lib/errors.js': ['Error'],
  'files/share-dialog.js': ['Enter', 'wide share'],
  'main.js': ['Escape', '.find input'],
  'ui/drop-list.js': ['Enter', 'Escape', 'Tab'],
  'ui/help-tip.js': ['Escape'],
  'ui/suggestions.js': ['Enter', 'Escape', 'Tab'],
  'person/date-field.js': ['Escape'],
  'map/map-dialog.js': ['page map-dialog'],
  'map/pin-picker.js': ['pin town'],
  'map/base-map.js': ['Enter'],
  'person/person-picker.js': ['Enter'],
  'person/generation-slider.js': ['.about-range output'],
  'person/narrowing.js': ['Backspace', '.find input'],
  'ui/form-keys.js': ['Enter', 'Tab'],
  'ui/progress.js': ['cover progress'],
};
const dir = new URL('../js/', import.meta.url);
const files = readdirSync(dir, { recursive: true }).filter(
  (file) => file.endsWith('.js') && !/^(i18n|vendor)\//.test(file),
);
const used = new Map();
const plain = [];
for (const file of files)
  for (const { tag, text } of literals(readFileSync(new URL(file, dir), 'utf8'))) {
    const add = (t) => {
      used.set(t, file);
      return t;
    };
    if (tag === 'tr') add(text);
    else if (tag === 'html') eachText(text, add);
    else plain.push({ file, text });
  }
const placeholders = (text) => (text.match(/\{\d+\}/g) || []).sort().join();

test('the Polish dictionary is complete', () => {
  assert.ok(used.size > 400);
  assert.deepEqual(
    [...used].filter(([text]) => !Object.hasOwn(PL, text)),
    [],
    'missing translation',
  );
  assert.deepEqual(
    Object.keys(PL).filter((text) => !used.has(text)),
    [],
    'unused entry',
  );
  assert.deepEqual(
    Object.entries(PL).filter(([text, translation]) => placeholders(text) !== placeholders(translation)),
    [],
    'different placeholders',
  );
  assert.deepEqual(
    Object.keys(PL).filter((text) => POLISH.test(text)),
    [],
    'Polish text in the code',
  );
});

test('texts in the code are marked for translation', () => {
  // Several words, or a single capitalised one, are probably something people read.
  const looksReadable = (text) =>
    /^[^<]*\p{L}{2,} \p{L}{2,}/u.test(text) || /^\p{Lu}\p{Ll}+$/u.test(text) || POLISH.test(text);
  assert.deepEqual(
    plain.filter(({ file, text }) => looksReadable(text) && !ACCEPTED[file]?.includes(text)),
    [],
  );
});

test('placeholders and whitespace survive in templates', () => {
  assert.equal(tr`born ${1950}`, 'born 1950');
  assert.equal(tr`cousin|female`, 'cousin');
  assert.equal(
    eachText('<b title="Close {0}">  Open {1} </b> ·', (text) => `[${text}]`),
    '<b title="[Close {0}]">  [Open {1}] </b> ·',
  );
});
