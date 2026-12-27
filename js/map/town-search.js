// Which of the many places called Nowa Wieś? Asks OpenStreetMap once per click, because its rules forbid searching on every key:
// https://operations.osmfoundation.org/policies/nominatim/
import { groupBy } from '../lib/collections.js';
import { clean, fold } from '../lib/text.js';
import { askFirst, askMap, townQuery } from './places.js';

const MAX_TOWNS = 40;
const HOME_COUNTRY = 'pl';

const regionOf = (address) => clean(address.state).replace(/^województwo /, '');
const nameOf = (hit) => hit.name || hit.display_name.split(',')[0];

/** The same name twice in one county needs the municipality too. */
export function townText(hit, isRepeated = false) {
  const { address } = hit;
  return [
    nameOf(hit),
    isRepeated && address.municipality,
    address.county || address.district,
    regionOf(address),
    address.country_code !== HOME_COUNTRY && address.country,
  ]
    .filter(Boolean)
    .filter((part, i, parts) => parts.indexOf(part) === i)
    .join(', ');
}

/** Exact names first, then places in Poland, by region. */
const byRelevance = (town) => (a, b) => {
  const isOther = (hit) => fold(nameOf(hit)) !== fold(town);
  const isAbroad = (hit) => hit.address.country_code !== HOME_COUNTRY;
  return (
    isOther(a) - isOther(b) ||
    isAbroad(a) - isAbroad(b) ||
    regionOf(a.address).localeCompare(regionOf(b.address), 'pl')
  );
};

/** `typed` may start with a street or a cemetery, which stays in front and is not sent: "Leśna 3, Nowa Wieś". Without a town nothing is sent. Returns [{ town, text, at }]. */
export async function findTowns(typed, wait) {
  const asked = townQuery(typed);
  if (!asked) return [];
  const { query, hits } = await askFirst(
    asked,
    (q) => askMap({ q, featureType: 'settlement', addressdetails: '1', limit: String(MAX_TOWNS) }),
    wait,
  );
  const parts = clean(typed).split(',').map(clean);
  const sorted = hits.sort(byRelevance(query.split(',')[0]));
  const repeated = groupBy(sorted, (hit) => townText(hit));
  const towns = sorted.map((hit) => {
    const town = townText(hit, repeated.get(townText(hit)).length > 1);
    const hasPrefix = parts.length > 1 && fold(parts[0]) !== fold(nameOf(hit));
    return { town, text: hasPrefix ? `${parts[0]}, ${town}` : town, at: [+hit.lat, +hit.lon] };
  });
  return [...new Map(towns.map((town) => [town.text, town])).values()];
}
