// The map library. It comes from another server, so the page must never wait for it to show the tree.
import { loadFile } from '../lib/load-file.js';

const ADDRESS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet';
const MAX_WAIT = 5000;

const STYLE = {
  rel: 'stylesheet',
  href: `${ADDRESS}.css`,
  integrity: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
  crossOrigin: '',
};
const SCRIPT = {
  src: `${ADDRESS}.js`,
  integrity: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
  crossOrigin: '',
};

/** Never fails and does not wait forever: without the library `createMap` says that there is no map. */
export function loadLeaflet() {
  const loaded = Promise.all([loadFile('link', STYLE), loadFile('script', SCRIPT)]);
  return Promise.race([
    loaded.catch((error) => console.warn(error)),
    new Promise((resolve) => {
      setTimeout(resolve, MAX_WAIT);
    }),
  ]);
}
