// The looks of the map. All services work without a key and require the credits shown in the corner.
import { tr } from '../i18n/i18n.js';
import { localStore, readJson, writeJson } from '../lib/storage.js';
import { POLAND } from './poland.js';

const LAYER_KEY = 'familytree-map-layer';
const MAX_ZOOM = 19;
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const GEOPORTAL =
  'https://mapy.geoportal.gov.pl/wss/service/PZGIK/ORTO/WMTS/StandardResolution?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
  '&LAYER=ORTOFOTOMAPA&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=EPSG:3857&TILEMATRIX=EPSG:3857:{z}&TILEROW={y}&TILECOL={x}';

const EOX_ZOOM = 14; // the closest view EOX has

/** `drawn`: a class that css/map.css darkens in dark mode, unlike photos. */
const street = (options) =>
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: MAX_ZOOM,
    className: 'drawn',
    attribution: OSM,
    ...options,
  });

const eox = (name, type, options) =>
  L.tileLayer(`https://tiles.maps.eox.at/wmts/1.0.0/${name}/default/g/{z}/{y}/{x}.${type}`, options);

const terrain = () =>
  L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
    maxZoom: MAX_ZOOM,
    maxNativeZoom: 17,
    className: 'drawn',
    attribution: `${OSM}, SRTM, &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)`,
  });

/** Detailed aerial photos of Poland, transparent beyond the border, over general ones of the whole world. */
const photos = () => [
  eox('s2cloudless-2020_3857', 'jpg', {
    maxZoom: MAX_ZOOM,
    maxNativeZoom: EOX_ZOOM,
    attribution:
      '<a href="https://cloudless.eox.at">EOxCloudless</a> by EOX (modified Copernicus Sentinel data 2020)',
  }),
  L.tileLayer(GEOPORTAL, {
    minZoom: 13,
    maxZoom: MAX_ZOOM,
    bounds: POLAND,
    attribution: '<a href="https://www.geoportal.gov.pl">Geoportal, GUGiK</a>',
  }),
];

/** Roads and names over the photos. Close up they come from the standard map, of which css/map.css leaves only the names and signs. */
const labels = () => [
  eox('streets_3857', 'png', { maxZoom: EOX_ZOOM, opacity: 0.7, attribution: OSM }),
  eox('overlay_bright_3857', 'png', { maxZoom: EOX_ZOOM }),
  street({ minZoom: EOX_ZOOM + 1, className: 'over-photo' }),
];

const satellite = () => L.layerGroup([...photos(), ...labels()]);

/** The switch in the corner of the map. The browser remembers the choice. */
export function addLayers(map) {
  const layers = { street: street(), satellite: satellite(), terrain: terrain() };
  const names = { street: tr`Standard`, satellite: tr`Satellite`, terrain: tr`Terrain` };
  const chosen = layers[readJson(localStore, LAYER_KEY)] || layers.street;
  chosen.addTo(map);
  const byName = Object.fromEntries(Object.keys(layers).map((key) => [names[key], layers[key]]));
  L.control.layers(byName, null, { position: 'topright' }).addTo(map);
  map.on('baselayerchange', ({ layer }) => {
    const key = Object.keys(layers).find((name) => layers[name] === layer);
    writeJson(localStore, LAYER_KEY, key);
  });
}
