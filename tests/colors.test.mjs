// Palette legibility: text at least 4.5:1, lines and icons at least 3:1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/base.css', import.meta.url), 'utf8');
const vars = (block) =>
  Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
const light = vars(css.match(/\.light-palette \{([^}]*)\}/)[1]);
const dark = vars(css.match(/:root\[data-theme='dark'\] \{([^}]*)\}/)[1]);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) =>
  rgb(h)
    .map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

for (const [name, v] of Object.entries({ jasna: light, ciemna: dark }))
  test(`palette contrast: ${name}`, () => {
    assert.deepEqual(Object.keys(v).sort(), Object.keys(light).sort());
    const bad = [];
    const need = (min, a, b, what) => {
      const r = ratio(a, b);
      if (r < min) bad.push(`${what}: ${r.toFixed(2)} < ${min}`);
    };
    for (const [a, b] of [
      ['ink', 'card'],
      ['ink', 'bg'],
      ['ink', 'soft'],
      ['ink', 'tint'],
      ['mute', 'card'],
      ['mute', 'soft'],
      ['mute', 'bg'],
      ['on-note', 'note'],
      ['mute', 'note'],
      ['ink', 'red-bg'],
      ['mute', 'red-bg'],
      ['red-ink', 'card'],
      ['warn', 'card'],
      ['warn', 'warn-bg'],
      ['ink', 'warn-bg'],
      ['mute', 'warn-bg'],
      ['on-b', 'b'],
      ['ink', 'hover'],
      ['ink', 'marked'],
      ['ink', 'green'],
      ['red-ink', 'red-bg'],
    ])
      need(4.5, v[a], v[b], `${a} on ${b}`);
    need(4.5, v['on-btn'], v.btn, 'on-btn on btn');
    for (const [a, b] of [
      ['b', 'bg'],
      ['trunk', 'bg'],
      ['trunk', 'card'],
      ['field', 'card'],
      ['b', 'card'],
      ['b', 'marked'],
      ['b', 'green'],
      ['grave', 'bg'],
      ['grave', 'card'],
      ['residence', 'card'],
      ['birth', 'card'],
    ])
      need(3, v[a], v[b], `${a} on ${b}`);
    assert.deepEqual(bad, []);
  });
