// Where to show people on the map. Addresses are looked up in OpenStreetMap (Nominatim) by name, without anyone's name.
import { PLACE_FIELDS, gravePinOf } from '../data/fields.js';
import { isDead } from '../family/names.js';
import { unique } from '../lib/collections.js';
import { localStore, readJson, writeJson } from '../lib/storage.js';
import { clean, fold } from '../lib/text.js';

/** The grave goes first, the place of birth last. */
const BY_IMPORTANCE = [...PLACE_FIELDS].reverse();
const PLACES_KEY = 'familytree-places';
const RECENT_KEY = 'familytree-recent-places';
const MAX_RECENT = 5;
const MIN_PIN_DISTANCE = 48;
const SEARCH_PAUSE = 1100;

// ---- What may be sent to the map services ----
export const STREET_OR_CEMETERY = /\d|^(ul|al|os|pl)\b|^cm(entarz|\b)/;
const HOUSE_NUMBER = /\s+\d+\s*[a-z]?(\s*\/\s*\d+\s*[a-z]?)?$/i;
const POSTAL_CODE = /\b\d{2}-\d{3}\b/g;

/** Only the town, without the street and the house number: "Leśna 3, 38-500 Sanok" → "Sanok", "Nowa Wieś 12" → "Nowa Wieś". Empty when there is no town. */
export function townQuery(text) {
  const parts = text.replace(POSTAL_CODE, '').split(',').map(clean).filter(Boolean);
  const towns = parts.filter((part) => !STREET_OR_CEMETERY.test(fold(part)));
  if (towns.length && !/^(powiat|gmina|wojewodztwo)\b/.test(fold(towns[0]))) return towns.join(', ');
  const withoutNumbers = parts.map((part) => part.replace(HOUSE_NUMBER, ''));
  return withoutNumbers.filter((part) => !STREET_OR_CEMETERY.test(fold(part))).join(', ');
}

// ---- Remembered places ----
/** Remembered in the browser: address → [latitude, longitude], or null when not found. */
export const recall = () => readJson(localStore, PLACES_KEY) || {};
export const remember = (text, at) => writeJson(localStore, PLACES_KEY, { ...recall(), [text]: at });

/** Without those looked up in vain. */
const withFound = (places) => Object.fromEntries(Object.entries(places).filter(([, at]) => at));

/** Places found by others, from the sheets. What this browser has found itself stays. */
export function learnPlaces(found) {
  const known = recall();
  const isNew = (text) => !known[text];
  if (Object.keys(found).some(isNew))
    writeJson(localStore, PLACES_KEY, { ...known, ...found, ...withFound(known) });
}

/** Places chosen lately from the suggestions, the newest first. */
export const recentPlaces = () => readJson(localStore, RECENT_KEY) || [];
export const noteRecent = (text) =>
  writeJson(localStore, RECENT_KEY, unique([text, ...recentPlaces()]).slice(0, MAX_RECENT));

export function forgetPlaces() {
  localStore.removeItem(PLACES_KEY);
  localStore.removeItem(RECENT_KEY);
}

/** What is looked up on the map: for a residence only the town. */
const queryOf = (p, field) => (field === 'address' ? townQuery(clean(p[field])) : clean(p[field]));

/** The places of these people that have been found, to be saved in their sheet: { text: [latitude, longitude] }. */
export function foundPlaces(people, saved = {}) {
  const known = { ...saved, ...withFound(recall()) };
  const queries = people.flatMap((p) => BY_IMPORTANCE.map((field) => queryOf(p, field)));
  const found = unique(queries).filter((query) => query && known[query]);
  return Object.fromEntries(found.map((query) => [query, known[query]]));
}

/** The grave of someone deceased, then where they lived, then where they were born: the first place that is on the map. `query`: what to look up, for a residence only the town. `wait`: it has not been looked up yet, `wanted`: the only field to look at. */
export function placeOf(p, known = {}, wanted = null) {
  const dead = isDead(p);
  const pin = dead && (!wanted || wanted === 'cemetery') && gravePinOf(p);
  if (pin) return { field: 'cemetery', text: clean(p.cemetery), at: pin, exact: true, dead };
  const places = BY_IMPORTANCE.filter((field) => dead || field !== 'cemetery')
    .map((field) => ({ field, text: clean(p[field]), query: queryOf(p, field), dead }))
    .filter(({ field, text }) => text && (!wanted || field === wanted));
  const place = places.find(({ query }) => query && known[query] !== null) || places[0];
  if (!place) return { dead, at: null };
  const { query } = place;
  return { ...place, at: known[query] || null, wait: !!query && !Object.hasOwn(known, query) };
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
