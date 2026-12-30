import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/fake-files.js';
import { localHints, onlineHints, shortPlace, splitPlace } from '../js/map/place-hints.js';
import { noteRecent } from '../js/map/places.js';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

test('a street or a cemetery is told apart from a town', () => {
  assert.deepEqual(splitPlace('Leśna 3, Sanok'), { prefix: 'Leśna 3', town: 'Sanok' });
  assert.deepEqual(splitPlace('Cmentarz Komunalny, Sanok'), { prefix: 'Cmentarz Komunalny', town: 'Sanok' });
  assert.deepEqual(splitPlace('Sanok, podkarpackie'), { prefix: '', town: 'Sanok, podkarpackie' });
  assert.deepEqual(splitPlace('Leśna 3'), { prefix: 'Leśna 3', town: '' });
});

test('the card shows a place without the county and the region', () => {
  assert.equal(shortPlace('Sanok, powiat sanocki, podkarpackie'), 'Sanok');
  assert.equal(shortPlace('Leśna 3, Sanok, powiat sanocki, podkarpackie'), 'Leśna 3, Sanok');
  assert.equal(shortPlace('Leśna 3'), 'Leśna 3');
  assert.equal(shortPlace('Łódź, woj. łódzkie'), 'Łódź');
  assert.equal(shortPlace('Krosno, przysiółek Wola'), 'Krosno, przysiółek Wola', 'what someone typed stays');
  assert.equal(shortPlace('Wólka przy młynie, gm. Zarszyn, podkarpackie'), 'Wólka przy młynie, gm. Zarszyn');
});

test('suggestions start with places chosen lately, then those in the family', () => {
  const people = [
    { birth_place: 'Krosno', address: 'Leśna 3, Sanok' },
    { birth_place: 'Krosno', cemetery: 'Cmentarz, Dukla' },
  ];
  assert.deepEqual(localHints(people, 'birth_place', ''), ['Krosno', 'Sanok', 'Dukla']);
  assert.deepEqual(localHints(people, 'address', 'les'), ['Leśna 3, Sanok']);
  assert.deepEqual(localHints(people, 'birth_place', 'Krosno'), [], 'nothing new to suggest');
  noteRecent('Rzeszów');
  assert.equal(localHints(people, 'birth_place', '')[0], 'Rzeszów');
  noteRecent('Szpital, Krosno');
  assert.equal(
    localHints(people, 'birth_place', '')[0],
    'Szpital, Krosno',
    'a hospital may be a place of birth',
  );
});

test('towns from the map come in full, and only the town is sent', async () => {
  const hit = (name, countrycode, county, state) => ({
    properties: { name, countrycode, county, state },
    geometry: { coordinates: [22, 50] },
  });
  const features = [
    hit('Krostitz', 'DE', 'Nordsachsen', 'Sachsen'),
    hit('Кросно', 'UA'),
    hit('Krosno', 'PL', undefined, 'województwo podkarpackie'),
    hit('Krosno', 'PL', undefined, 'województwo podkarpackie'),
  ];
  const asked = [];
  const old = globalThis.fetch;
  globalThis.fetch = async (url) => {
    asked.push(new URL(url).searchParams.get('q'));
    return new Response(JSON.stringify({ features }));
  };
  const texts = (await onlineHints('Leśna 3, Kros')).map(({ text }) => text);
  assert.deepEqual(texts, ['Leśna 3, Krosno, podkarpackie']);
  assert.deepEqual(await onlineHints('Leśna 3'), []);
  assert.deepEqual(asked, ['Kros']);
  globalThis.fetch = old;
});
