// Sheets and links can come from strangers, so nothing in them may freeze the page, break it or send data elsewhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { drive } from './helpers/google.js';
import { cleanPerson } from '../js/data/tree-format.js';
import { isEmail, mailUrl } from '../js/lib/text.js';
import { placeOf, townQuery } from '../js/map/places.js';
import { photoUrl } from '../js/ui/images.js';

test('an e-mail address: a long text does not freeze the page and cannot add recipients', () => {
  for (const good of ['ola@x.pl', 'jan.kos+tree@mail.example.com']) assert.ok(isEmail(good), good);
  for (const bad of ['ola', 'ola@x', 'a b@x.pl', 'a@b@x.pl', 'a@b.pl?bcc=x@evil.com', 'a@b.pl?subject=x'])
    assert.ok(!isEmail(bad), bad);
  const start = performance.now();
  assert.ok(!isEmail(`${'@.'.repeat(25_000)} x`));
  assert.ok(performance.now() - start < 200);
  assert.equal(mailUrl('ola@x.pl'), 'mailto:ola@x.pl');
  assert.equal(mailUrl('a?bcc=b&c@x.pl'), 'mailto:a%3Fbcc%3Db%26c@x.pl');
});

test('a damaged photo is left out, and every accepted one can be shown', () => {
  const photo = (body) => cleanPerson({ id: 'a', photo: `data:image/png;base64,${body}` }).photo;
  for (const bad of ['A', 'AAAAA', 'AA=A', 'AAA==', '=', '']) assert.equal(photo(bad), '', bad);
  for (const good of ['AAAA', 'AAA=', 'AA==', 'AAA']) assert.match(photoUrl(photo(good)), /^blob:/, good);
});

test('of a residence only the town goes to the map services', () => {
  const towns = {
    'Leśna 3, Sanok': 'Sanok',
    'ul. Leśna 3/5, 38-500 Sanok, powiat sanocki': 'Sanok, powiat sanocki',
    'Nowa Wieś 12': 'Nowa Wieś',
    'Nowa Wieś 12a, powiat rzeszowski': 'Nowa Wieś, powiat rzeszowski',
    'Cmolas 7': 'Cmolas',
    'ul. Leśna 3': '',
  };
  for (const [text, town] of Object.entries(towns)) assert.equal(townQuery(text), town, text);
  const place = placeOf({ address: 'Leśna 3, Sanok' }, { Sanok: [49.5, 22.2] });
  assert.deepEqual([place.text, place.query, place.at], ['Leśna 3, Sanok', 'Sanok', [49.5, 22.2]]);
  assert.equal(placeOf({ address: 'ul. Leśna 3' }).wait, false, 'nothing to look up');
});

test('in a new file only the owner can share', async () => {
  const { s, log } = await drive();
  const id = await s.create('My family');
  const change = log.find(({ method, path }) => method === 'PATCH' && path.endsWith(`/files/${id}`));
  assert.deepEqual(change.body, { writersCanShare: false });
  assert.ok(!s.openSharing.has(id));
});

test('when Google does not stop the editors from sharing, it is tried again, and then the file is marked', async () => {
  for (const [failures, isOpen] of [
    [1, false],
    [2, true],
  ]) {
    const { s } = await drive();
    const real = globalThis.fetch;
    let left = failures;
    globalThis.fetch = (url, options = {}) =>
      options.method === 'PATCH' && left-- > 0
        ? Promise.reject(new TypeError('Failed to fetch'))
        : real(url, options);
    try {
      const id = await s.create('My family');
      assert.equal(s.openSharing.has(id), isOpen, `failures: ${failures}`);
    } finally {
      globalThis.fetch = real;
    }
  }
});

test('every page has a content policy and no scripts of its own inside', () => {
  for (const page of ['index.html', 'about.html', 'privacy.html']) {
    const text = readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');
    const [, scripts] = /Content-Security-Policy[^]*?script-src ([^;]+);/.exec(text);
    assert.doesNotMatch(scripts, /unsafe|\*/, page);
    assert.doesNotMatch(
      scripts,
      /https:(?!\/\/(accounts|apis)\.google\.com)/,
      `${page}: scripts only from here and Google`,
    );
    assert.doesNotMatch(text, /<script>|\son\w+=/, page);
  }
});
