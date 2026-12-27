import './helpers/english.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => kept.set(key, value),
  removeItem: (key) => kept.delete(key),
};
const { forgetChoice, saveChoice, startingChoice } = await import('../js/map/map-choice.js');

const ix = {
  byId: new Map(['1', '2', '3'].map((id) => [id, { id }])),
  ancestors: () => [],
  descendants: (id) => (id === '1' ? ['2'] : []),
};
const open = (options) => {
  const { chosen, scope, place } = startingChoice(ix, { files: ['a', 'b'], selected: [], ...options });
  return [chosen, scope, place];
};

test('the filters of the map are remembered, but the people only for the same files', () => {
  assert.deepEqual(open(), [[], 'descendants', 'last']);
  saveChoice({ ...startingChoice(ix, { files: ['a', 'b'], selected: [] }), chosen: ['1'], place: 'address' });
  assert.deepEqual(open({ files: ['b', 'a'] }), [['1'], 'descendants', 'address']);
  assert.deepEqual(open({ files: ['c'] }), [[], 'descendants', 'address']);
});

test('opening the map from a card shows that person and does not change what is remembered', () => {
  saveChoice({ tree: 'a,b', chosen: ['1'], scope: 'descendants', place: 'birth_place' });
  assert.deepEqual(open({ focusId: '2' }), [['1'], 'descendants', 'last']);
  assert.deepEqual(open({ focusId: '3' }), [[], 'descendants', 'last']);
  assert.deepEqual(open(), [['1'], 'descendants', 'birth_place']);
});

test('people selected in the tree replace the chosen ones once', () => {
  assert.deepEqual(open({ selected: ['3'] })[0], ['3']);
  saveChoice({ tree: 'a,b', chosen: ['1'], scope: 'relatives', place: 'last', selected: '3' });
  assert.deepEqual(open({ selected: ['3'] })[0], ['1']);
  forgetChoice();
  assert.deepEqual(open(), [[], 'descendants', 'last']);
});
