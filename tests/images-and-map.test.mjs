import test from 'node:test';
import assert from 'node:assert/strict';

test('map: the living at their residence, the dead at their grave, and nearby pins are grouped', async () => {
  const { placeOf, clusters, seek, recall } = await import('../js/map/places.js');
  const known = { Sanok: [49.5, 22.2], Nigdzie: null };
  const see = (p) => {
    const x = placeOf(p, known);
    return [x.at, !!x.wait, !!x.exact];
  };
  assert.deepEqual(see({ address: 'Sanok', cemetery: 'X' }), [[49.5, 22.2], false, false]);
  assert.deepEqual(see({ address: 'Sanok', deceased: true, cemetery: 'Lesko' }), [null, true, false]);
  assert.deepEqual(see({ address: 'Sanok', death_date: '1990', grave_lat: 50, grave_lng: 20 }), [
    [50, 20],
    false,
    true,
  ]);
  assert.deepEqual(
    see({ grave_lat: 50, grave_lng: 20 }),
    [null, false, false],
    'a grave pin does not apply to the living',
  );
  assert.deepEqual(see({ address: 'Nigdzie' }), [null, false, false]);
  const field = (p) => placeOf(p, known).field;
  assert.equal(
    field({ deceased: true, cemetery: 'Sanok', address: 'Lesko', birth_place: 'Krosno' }),
    'cemetery',
  );
  assert.equal(field({ deceased: true, address: 'Lesko', birth_place: 'Krosno' }), 'address');
  assert.equal(field({ birth_place: 'Krosno' }), 'birth_place');
  const buried = { deceased: true, grave_lat: 50, grave_lng: 20, birth_place: 'Sanok' };
  assert.deepEqual(placeOf(buried, known, 'birth_place').at, [49.5, 22.2], 'the place asked for');
  assert.deepEqual(
    see({ address: 'Nigdzie', birth_place: 'Sanok' }),
    [[49.5, 22.2], false, false],
    'not found',
  );
  assert.deepEqual(see({}), [null, false, false], 'nothing to show');
  assert.deepEqual(
    clusters(
      [
        [0, 0],
        [10, 10],
        [200, 0],
      ].map(([x, y]) => ({ xy: { x, y } })),
    ).map((g) => g.length),
    [2, 1],
  );
  const box = {};
  const asked = [];
  const old = [globalThis.localStorage, globalThis.fetch];
  globalThis.localStorage = {
    getItem: (k) => box[k] ?? null,
    setItem: (k, v) => {
      box[k] = v;
    },
  };
  globalThis.fetch = async (u) => {
    const q = new URL(u).searchParams.get('q');
    asked.push(q);
    return new Response(JSON.stringify(q === 'Sanok' ? [{ lat: '49.5', lon: '22.2' }] : []));
  };
  await seek(['Cmentarz, Sanok', 'Nowhere', 'Nowhere'], () => true, 0);
  assert.deepEqual(
    [asked, recall()],
    [['Cmentarz, Sanok', 'Sanok', 'Nowhere'], { 'Cmentarz, Sanok': [49.5, 22.2], Nowhere: null }],
    'when the whole address is missing it looks for the town, and does not send repeats',
  );
  [globalThis.localStorage, globalThis.fetch] = old;
});

test('background: the tree has a crown and roots, and fits its width to the screen', async () => {
  const { shape } = await import('../js/tree/backdrop-shape.js');
  const span = (t) => {
    const x = t.points.map((p) => p.x);
    return Math.max(...x) - Math.min(...x);
  };
  for (const ratio of [0.4, 0.55, 1, 1.6, 2.4]) {
    const t = shape(ratio);
    const wide = Math.max(0.5, ratio) * 1000;
    assert.ok(span(t) > wide * 0.8 && span(t) < wide * 1.1, `${ratio}: width ${span(t)}`);
    assert.ok(
      t.points.some((p) => p.y < -600) && t.points.some((p) => p.y > 150),
      'it is above and below the ground',
    );
    assert.ok(t.points.every((p, i) => p.up < i) && t.leaves.flat().every((l) => t.points[l.at]));
  }
  const drawn = shape(1.6).chains.flatMap(([, ...rest]) => rest);
  assert.equal(new Set(drawn).size, drawn.length, 'no point belongs to two branches');
  assert.deepEqual(shape(1.6), shape(1.6), 'always the same');
});

test('cropping: the crop never leaves the photo, and the point under the cursor stays in place', async () => {
  const { keepInside, zoomAt } = await import('../js/ui/crop-geometry.js');
  const img = { w: 4000, h: 3000 };
  assert.deepEqual(keepInside(img, { x: 0, y: 9999, side: 9999 }), { x: 1500, y: 1500, side: 3000 });
  assert.equal(keepInside(img, { x: 0, y: 0, side: 1 }).side, 375, 'zoomed in at most eight times');
  const a = { x: 2000, y: 1500, side: 2000 };
  const b = zoomAt(img, a, 1000, 0.25, 0.75);
  const spot = (c, k, u) => c[k] + (u - 0.5) * c.side;
  assert.deepEqual(
    [spot(b, 'x', 0.25), spot(b, 'y', 0.75), b.side],
    [spot(a, 'x', 0.25), spot(a, 'y', 0.75), 1000],
  );

  const wide = { ...img, ratio: 3 / 2 }; // a grave: 3 wide for 2 high
  assert.deepEqual(keepInside(wide, { x: 0, y: 0, side: 9999 }), { x: 2000, y: 4000 / 3, side: 4000 });
  assert.equal(keepInside({ w: 3000, h: 4000, ratio: 3 / 2 }, { x: 0, y: 0, side: 9999 }).side, 3000);
  const c = zoomAt(wide, a, 1000, 0.25, 0.75);
  const down = (crop) => crop.y + (0.25 * crop.side) / 1.5;
  assert.ok(Math.abs(down(c) - down(a)) < 1e-9);
});

test('towns with the same name are told apart, and the street or the cemetery stays in front', async () => {
  const { findTowns } = await import('../js/map/town-search.js');
  const hit = (name, municipality, county, state, code = 'pl') => ({
    name,
    lat: '50',
    lon: '22',
    address: { municipality, county, state: `województwo ${state}`, country_code: code, country: 'Kraj' },
  });
  const hits = [
    hit('Nowa Wieś Mała', 'gmina X', 'powiat x', 'dolnośląskie'),
    hit('Nowa Wieś', 'gmina Hyżne', 'powiat rzeszowski', 'podkarpackie'),
    hit('Nowa Wieś', 'gmina Tyczyn', 'powiat rzeszowski', 'podkarpackie'),
    hit('Nowa Wieś', 'gmina Pasłęk', 'powiat elbląski', 'mazowieckie'),
  ];
  const old = globalThis.fetch;
  globalThis.fetch = async (u) =>
    new Response(JSON.stringify(new URL(u).searchParams.get('q').startsWith('Nowa') ? hits : []));
  const textsFor = async (typed) => (await findTowns(typed, 0)).map((town) => town.text);
  const full = [
    'Nowa Wieś, powiat elbląski, mazowieckie',
    'Nowa Wieś, gmina Hyżne, powiat rzeszowski, podkarpackie',
    'Nowa Wieś, gmina Tyczyn, powiat rzeszowski, podkarpackie',
    'Nowa Wieś Mała, powiat x, dolnośląskie',
  ];
  assert.deepEqual(await textsFor('Nowa Wieś'), full);
  assert.deepEqual(
    await textsFor('Cmentarz, Nowa Wieś'),
    full.map((text) => `Cmentarz, ${text}`),
  );
  assert.equal((await textsFor('Nowa Wieś, rzeszowski'))[0], full[0], 'a county typed by hand is replaced');
  assert.deepEqual(await textsFor('Nowhere'), []);
  globalThis.fetch = async () => assert.fail('a street without a town must not be sent');
  for (const typed of ['ul. Leśna 3', 'ul. Leśna 3, 38-500', 'Cmentarz Komunalny'])
    assert.deepEqual(await textsFor(typed), []);
  globalThis.fetch = old;
});

test('found towns go to the sheet and come back from it, without rubbish and without house numbers', async () => {
  const { foundPlaces, learnPlaces, recall } = await import('../js/map/places.js');
  const { toGrids } = await import('../js/sheet/write.js');
  const { fromGrids } = await import('../js/sheet/read.js');
  const { emptyTree } = await import('../js/data/tree-format.js');
  const box = {};
  const old = globalThis.localStorage;
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => (box[k] = v) };
  try {
    learnPlaces({ Sanok: [49.5, 22.2], Krosno: [49.7, 21.8] });
    const people = [{ address: 'Leśna 3, Sanok', birth_place: 'Nowhere' }];
    const places = foundPlaces(people, { Nowhere: [1, 2], Lesko: [3, 4] });
    assert.deepEqual(places, { Sanok: [49.5, 22.2], Nowhere: [1, 2] }, 'only the places of these people');
    const read = (kept) => fromGrids(toGrids(emptyTree('T'), { places: kept }), 'f', 'T').keep.places;
    assert.deepEqual(read(places), places);
    assert.deepEqual(read({ Sanok: 'x', Lesko: [1], Krosno: [1, 2] }), { Krosno: [1, 2] });
    learnPlaces({ Sanok: [0, 0], Lesko: [3, 4] });
    assert.deepEqual(
      [recall().Sanok, recall().Lesko],
      [
        [49.5, 22.2],
        [3, 4],
      ],
      'its own findings stay',
    );
  } finally {
    globalThis.localStorage = old;
  }
});
