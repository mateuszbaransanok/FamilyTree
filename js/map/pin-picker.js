import { tr } from '../i18n/i18n.js';
import { toast } from '../ui/feedback.js';
import { createMap, showPoland } from './base-map.js';

const PIN_ZOOM = 16;
export const TOWN_ZOOM = 12;
const SEARCH_ZOOM = 14;
const LOCATED_ZOOM = 19;
const NO_MAP = { set() {}, clear() {}, locate() {}, showTown() {}, remove() {} };
/** Six decimal places are about ten centimetres. */
const round = (x) => Number(x.toFixed(6));

const pinIcon = (className = 'pin') =>
  L.divIcon({
    className,
    iconSize: [30, 38],
    iconAnchor: [15, 37],
    html: '<svg viewBox="0 0 30 38"><path d="M15 37S28 24 28 14A13 13 0 0 0 2 14c0 10 13 23 13 23z"/><circle cx="15" cy="14" r="5"/></svg>',
  });

export const townIcon = () => pinIcon('pin town');

/** A click or a drag places the pin. `onChange` gets [latitude, longitude], or null when there is no pin. */
export function pinPicker(el, start, onChange) {
  const map = createMap(el);
  if (!map) return NO_MAP;
  let marker = null;
  let town = null;
  const changed = (lat, lng) => onChange([round(lat), round(lng)]);

  const put = (lat, lng) => {
    town?.remove();
    if (marker) {
      marker.setLatLng([lat, lng]);
      return;
    }
    marker = L.marker([lat, lng], { icon: pinIcon(), draggable: true }).addTo(map);
    marker.on('dragend', () => {
      const point = marker.getLatLng();
      changed(point.lat, point.lng);
    });
  };
  const set = ([lat, lng], zoom = PIN_ZOOM) => {
    put(lat, lng);
    if (zoom) map.setView([lat, lng], zoom);
    changed(lat, lng);
  };
  /** A pale pin where the name was found. It is only a preview, so it is not saved. */
  const showTown = (at) => {
    town?.remove();
    if (!marker) town = L.marker(at, { icon: townIcon(), interactive: false }).addTo(map);
    map.setView(at, SEARCH_ZOOM);
  };
  const clear = () => {
    marker?.remove();
    marker = null;
    onChange(null);
  };
  const locate = (button) => {
    if (!navigator.geolocation) {
      toast(tr`This browser does not provide your location.`, 'bad');
      return;
    }
    button.disabled = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        button.disabled = false;
        set([coords.latitude, coords.longitude], LOCATED_ZOOM);
        toast(tr`Marked to within about ${Math.round(coords.accuracy)} m. You can move the pin.`);
      },
      () => {
        button.disabled = false;
        toast(tr`Could not get your location. Allow it in the browser or click the place on the map.`, 'bad');
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  map.zoomControl.setPosition('bottomright'); // the search is at the top
  if (start) {
    put(...start);
    map.setView(start, PIN_ZOOM);
  } else showPoland(map);
  map.on('click', ({ latlng }) => set([latlng.lat, latlng.lng], null));
  return { set, clear, locate, showTown, remove: () => map.remove() };
}
