// Where to show people on the map. Addresses are looked up in OpenStreetMap (Nominatim) by name, without anyone's name.
import { gravePinOf } from '../data/fields.js';
import { isDead } from '../family/names.js';
import { unique } from '../lib/collections.js';
import { readJson, writeJson } from '../lib/storage.js';
import { clean } from '../lib/text.js';

const PLACES_KEY = 'familytree-places';
const RECENT_KEY = 'familytree-recent-places';
const MAX_RECENT = 5;
const MIN_PIN_DISTANCE = 48;
const SEARCH_PAUSE = 1100;

/** Remembered in the browser: address → [latitude, longitude], or null when not found. */
export const recall = () => readJson(localStorage, PLACES_KEY) || {};
export const remember = (text, at) => writeJson(localStorage, PLACES_KEY, { ...recall(), [text]: at });

/** Places chosen lately from the suggestions, the newest first. */
export const recentPlaces = () => readJson(localStorage, RECENT_KEY) || [];
export const noteRecent = (text) =>
  writeJson(localStorage, RECENT_KEY, unique([text, ...recentPlaces()]).slice(0, MAX_RECENT));

export function forgetPlaces() {
  localStorage.removeItem(PLACES_KEY);
  localStorage.removeItem(RECENT_KEY);
}

/** The grave of someone deceased, then where they lived, then where they were born: the first place that is on the map. `wait`: its name has not been looked up yet, `wanted`: the only field to look at. */
export function placeOf(p, known = {}, wanted = null) {
  const dead = isDead(p);
  const pin = dead && (!wanted || wanted === 'cemetery') && gravePinOf(p);
  if (pin) return { field: 'cemetery', text: clean(p.cemetery), at: pin, exact: true, dead };
  const places = [dead && 'cemetery', 'address', 'birth_place']
    .filter(Boolean)
    .map((field) => ({ field, text: clean(p[field]), dead }))
    .filter(({ field, text }) => text && (!wanted || field === wanted));
  const place = places.find(({ text }) => known[text] !== null) || places[0];
  if (!place) return { dead, at: null };
  return { ...place, at: known[place.text] || null, wait: !Object.hasOwn(known, place.text) };
}

/** Groups people who would overlap on screen. */
export function clusters(spots, distance = MIN_PIN_DISTANCE) {
  const groups = [];
  for (const spot of spots) {
    const group = groups.find(
      ([first]) => Math.hypot(first.xy.x - spot.xy.x, first.xy.y - spot.xy.y) < distance,
    );
    if (group) group.push(spot);
    else groups.push([spot]);
  }
  return groups;
}

// ---- Searching ----
let nextSearch = 0; // shared by all dialogs
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** `params`: see https://nominatim.org/release-docs/latest/api/Search/ */
export async function askMap(params) {
  const query = new URLSearchParams({ format: 'jsonv2', 'accept-language': 'pl', ...params });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${query}`);
  if (!response.ok) throw new Error(`OpenStreetMap: ${response.status}`);
  return response.json();
}

/** When the whole address is not on the map, the town is enough, that is the part after the comma. */
function queriesFor(text) {
  const town = text.split(',').map(clean).filter(Boolean).slice(1).join(', ');
  return unique([text, town].filter(Boolean));
}

/** The first query with any hits, at most one per second, as OpenStreetMap requires. */
export async function askFirst(text, ask, wait = SEARCH_PAUSE) {
  let result = { query: text, hits: [] };
  for (const query of queriesFor(text)) {
    const start = Math.max(Date.now(), nextSearch);
    nextSearch = start + wait;
    await pause(start - Date.now());
    result = { query, hits: await ask(query) };
    if (result.hits.length) break;
  }
  return result;
}

/** Looks up addresses one by one. `onFound` runs after each; false stops. */
export async function seek(texts, onFound, wait) {
  for (const text of unique(texts)) {
    const { hits } = await askFirst(text, (q) => askMap({ q, limit: '1' }), wait);
    remember(text, hits.length ? [+hits[0].lat, +hits[0].lon] : null);
    if (!onFound()) return;
  }
}
