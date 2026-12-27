// Local preview. The browser caches nothing, so a plain refresh shows the latest version.
// Only the files of the site are served, and only under a local address, so that no other page can read the repository.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import process from 'node:process';

const PORT = Number(process.env.PORT) || 5173;
const HOSTS = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
const SITE_FILE = /^\/(?:(?:index|about|privacy)\.html|(?:css|img|js)\/[\w./-]+)$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/** Null when there is nothing to show. The URL parser has already resolved every "..". */
async function fileFor(url) {
  const { pathname } = new URL(url, 'http://localhost');
  const path = pathname === '/' ? '/index.html' : pathname;
  const type = TYPES[extname(path)];
  if (!type || !SITE_FILE.test(path)) return null;
  const body = await readFile(new URL(`.${path}`, import.meta.url)).catch(() => null);
  return body && { type, body };
}

const server = createServer(async ({ url, headers }, response) => {
  const file = HOSTS.includes(headers.host) && URL.canParse(url, 'http://localhost') && (await fileFor(url));
  response.writeHead(file ? 200 : 404, {
    'Content-Type': file ? file.type : 'text/plain',
    'Cache-Control': 'no-store',
  });
  response.end(file ? file.body : 'Not found');
});
server.listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`));
