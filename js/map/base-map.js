import { html, put } from '../ui/dom.js';
import { addLayers } from './layers.js';
import { POLAND } from './poland.js';

export const showPoland = (map) => map.fitBounds(POLAND, { animate: false });

/** Null when Leaflet failed to load. */
export function createMap(el) {
  if (!window.L) {
    put(
      el,
      html`<p class="empty">
        The map could not be loaded. Check your internet connection and refresh the page.
      </p>`,
    );
    return null;
  }
  const map = L.map(el);
  addLayers(map);
  // Leaflet does not notice the dialog changing size or the form only just appearing.
  const resized = new ResizeObserver(() => map.invalidateSize());
  resized.observe(el);
  map.on('unload', () => resized.disconnect());
  return map;
}
