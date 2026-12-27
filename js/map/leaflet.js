// The map library, unchanged from the npm package. The page never waits for it to show the tree.
import { loadFile } from '../lib/load-file.js';

const ADDRESS = 'js/vendor/leaflet-1.9.4/leaflet';
const MAX_WAIT = 5000;

const STYLE = { rel: 'stylesheet', href: `${ADDRESS}.css` };
const SCRIPT = { src: `${ADDRESS}.js` };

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
