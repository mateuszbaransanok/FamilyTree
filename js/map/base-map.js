import { tr } from '../i18n/i18n.js';
import { html, put } from '../ui/dom.js';
import { addLayers } from './layers.js';
import { POLAND } from './poland.js';

export const showPoland = (map) => map.fitBounds(POLAND, { animate: false });

/** The sources of a map have to be given, but they stay folded into an (i) in its corner until someone clicks it. */
function foldSources(map) {
  const control = map.attributionControl;
  control.setPrefix(false); // the name of the library is not required
  const el = control.getContainer();
  const fold = (isFolded) => {
    el.classList.toggle('folded', isFolded);
    el.ariaExpanded = String(!isFolded);
  };
  Object.assign(el, { tabIndex: 0, role: 'button', title: tr`Map sources`, ariaLabel: tr`Map sources` });
  fold(true);
  el.addEventListener('click', ({ target }) => {
    const link = target.closest('a');
    if (link)
      Object.assign(link, { target: '_blank', rel: 'noopener' }); // the app stays open
    else fold(!el.classList.contains('folded'));
  });
  el.addEventListener('keydown', (event) => {
    const { key, target } = event;
    if (target !== el || (key !== 'Enter' && key !== ' ')) return;
    event.preventDefault();
    fold(!el.classList.contains('folded'));
  });
}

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
  foldSources(map);
  // Leaflet does not notice the dialog changing size or the form only just appearing.
  const resized = new ResizeObserver(() => map.invalidateSize());
  resized.observe(el);
  map.on('unload', () => resized.disconnect());
  return map;
}
