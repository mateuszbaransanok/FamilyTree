// What to suggest while a place is being typed: recently chosen places, those already in the family and towns from Photon.
// Photon (https://photon.komoot.io) searches the same OpenStreetMap data as Nominatim, but allows asking on every key.
import { clean, fold, matcher } from '../lib/text.js';
import { recentPlaces } from './places.js';
import { townText } from './town-search.js';

const MAX_LOCAL = 5;
const MAX_ONLINE = 6;
const MIN_LETTERS = 3;
const AROUND_POLAND = '14,48.9,24.3,55';
const PLACE_FIELDS = ['birth_place', 'address', 'cemetery'];
const STREET_OR_CEMETERY = /\d|^(ul|al|os|pl)\b|^cm/;

/** "Leśna 3, Sanok" → a street and a town. "Sanok, podkarpackie" is only a town. */
export function splitPlace(text) {
  const [first, ...rest] = clean(text).split(',').map(clean);
  if (!STREET_OR_CEMETERY.test(fold(first))) return { prefix: '', town: clean(text) };
  return { prefix: first, town: rest.filter(Boolean).join(', ') };
}

/** Without the county and the region: "Leśna 3, Sanok, powiat sanocki, podkarpackie" → "Leśna 3, Sanok". */
export function shortPlace(text) {
  const { prefix, town } = splitPlace(text);
  return [prefix, town.split(', ')[0]].filter(Boolean).join(', ');
}

/** The most frequent first. A place of birth is a town, so streets and cemeteries are left out of it. */
function familyPlaces(people, field) {
  const counts = new Map();
  const add = (text, weight) => text && counts.set(text, (counts.get(text) || 0) + weight);
  for (const person of people)
    for (const name of PLACE_FIELDS) {
      const text = clean(person[name]);
      if (name === field) add(text, 2);
      else add(splitPlace(text).town, 1);
    }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([text]) => text);
}

export function localHints(people, field, typed) {
  const matches = matcher(typed);
  const recent = recentPlaces().filter((text) => field !== 'birth_place' || !splitPlace(text).prefix);
  return [...new Set([...recent, ...familyPlaces(people, field)])]
    .filter((text) => matches(text) && text !== clean(typed))
    .slice(0, MAX_LOCAL);
}

function toHint({ properties: { name, county, state }, geometry }, prefix) {
  const [lon, lat] = geometry.coordinates;
  const town = townText({ name, address: { county, state, country_code: 'pl' } });
  return { town, text: prefix ? `${prefix}, ${town}` : town, at: [lat, lon] };
}

/** Returns [{ town, text, at }]. Only towns in Poland: the full search finds foreign ones, by their Polish names. */
export async function onlineHints(typed, signal) {
  const { prefix, town } = splitPlace(typed);
  if (town.length < MIN_LETTERS) return [];
  // `default` means local names. Otherwise the language of the browser decides.
  const query = new URLSearchParams({
    q: town,
    lang: 'default',
    layer: 'city',
    limit: '20',
    bbox: AROUND_POLAND,
  });
  const response = await fetch(`https://photon.komoot.io/api/?${query}`, { signal });
  if (!response.ok) throw new Error(`Photon: ${response.status}`);
  const { features } = await response.json();
  const hints = features
    .filter(({ properties }) => properties.countrycode === 'PL')
    .map((feature) => toHint(feature, prefix));
  return [...new Map(hints.map((hint) => [hint.text, hint])).values()].slice(0, MAX_ONLINE);
}
