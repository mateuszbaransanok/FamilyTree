import { tr } from '../i18n/i18n.js';
import { html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { TOWN_ZOOM, townIcon } from './pin-picker.js';

/** Above the zoom buttons. */
export function addFitButton(map, onClick) {
  const control = L.control({ position: 'bottomright' });
  control.onAdd = () => {
    const box = L.DomUtil.create('div', 'leaflet-bar');
    const label = tr`Show all pins`;
    put(
      box,
      html`<a href="#" class="fit" role="button" title="${label}" aria-label="${label}">${icon('fit')}</a>`,
    );
    L.DomEvent.disableClickPropagation(box);
    box.onclick = (event) => {
      event.preventDefault();
      onClick();
    };
    return box;
  };
  control.addTo(map);
}

const foundTowns = new WeakMap();

/** One pale pin at a time, with the name of the town. */
export function showFoundTown(map, { town, at }) {
  foundTowns.get(map)?.remove();
  const marker = L.marker(at, { icon: townIcon() }).addTo(map);
  foundTowns.set(map, marker);
  map.setView(at, TOWN_ZOOM);
  marker.bindPopup(put(document.createElement('div'), html`${town}`), { offset: [0, -28] }).openPopup();
}
