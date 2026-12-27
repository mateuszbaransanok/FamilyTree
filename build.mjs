// Puts the site to publish in _site: all modules in one file, so that a phone does not fetch over a hundred of them.
// Styles and scripts get the version in their address, so everyone sees the new site right away.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { buildSync } from 'esbuild';

const OUT = '_site';
const PAGES = ['index.html', 'about.html', 'privacy.html'];
const LOCAL_FILE = /(?<=(?:href|src)=")((?:css|js)\/[^"]+)/g;
const version = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 12);

rmSync(OUT, { recursive: true, force: true });
for (const name of ['css', 'img', 'js/early.js', 'js/vendor'])
  cpSync(name, `${OUT}/${name}`, { recursive: true });
for (const page of PAGES)
  writeFileSync(`${OUT}/${page}`, readFileSync(page, 'utf8').replace(LOCAL_FILE, `$1?v=${version}`));

buildSync({
  entryPoints: ['js/main.js'],
  outfile: `${OUT}/js/main.js`,
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  charset: 'utf8',
  logLevel: 'info',
});
