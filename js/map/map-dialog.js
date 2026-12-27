import { fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { connectSearch, searchField } from '../person/search.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { createMap, showPoland } from './base-map.js';
import { faceMarker } from './face-markers.js';
import { loadLeaflet } from './leaflet.js';
import { addFitButton, showFoundTown } from './map-controls.js';
import { clusters, placeOf, recall, seek } from './places.js';
import { listTowns } from './town-list.js';

const GRAVE_ZOOM = 16;
const TOWN_ZOOM = 13;
const PLACES_PER_PERSON = 3;

// ---- Information below the map ----
const missingReason = ({ text }) => (text ? tr`not found: ${text}` : tr`no place given`);

const missingList = (spots, isOpen) =>
  html`<details ${isOpen && html`open`}>
    <summary>Not shown on the map: ${spots.length}</summary>
    <ul class="plain">
      ${spots.map((spot) => html`<li>${fullName(spot.p)}<small> ${missingReason(spot)}</small></li>`)}
    </ul>
  </details>`;

function mapInfo(spots, { isSeeking, error, focusId }) {
  const waiting = spots.filter((spot) => spot.wait);
  const missing = spots.filter((spot) => !spot.at && !spot.wait);
  const progress = html`<p class="muted" role="status">
    Finding places on the map. Remaining: ${waiting.length}
  </p>`;
  return html`${error && html`<p class="err" role="alert">${error}</p>`} ${isSeeking && progress}
  ${
    missing.length > 0 &&
    missingList(
      missing,
      missing.some(({ p }) => p.id === focusId),
    )
  }`;
}

// ---- Dialog ----
/** `people`: those visible in the tree, `focusId`: whom to show right away, `field`: at which of their places. */
export async function mapDialog(people, { onPerson, focusId, field }) {
  await loadLeaflet();
  const el = dialog(
    html`<h2>Map</h2>
      <p class="muted">
        People currently visible in the tree, at the first known place: burial, residence, birth. Only the
        names of places are sent to OpenStreetMap.
      </p>
      <div class="map-box">
        <div class="map"></div>
        ${searchField(icon('search'), tr`Person or town`)}
      </div>
      <div class="map-info"></div>`,
    { className: 'page map-dialog' },
  );
  const box = $('.map', el);
  const map = createMap(box);
  if (!map) return;
  const layer = L.layerGroup().addTo(map);
  let toOpen = focusId;
  let wasMoved = false;
  let isSeeking = false;

  const spots = () => {
    const known = recall();
    return people.map((p) => ({ p, ...placeOf(p, known, p.id === focusId ? field : null) }));
  };
  const visible = () => spots().filter((spot) => spot.at);
  const waitingTexts = () =>
    spots()
      .filter((spot) => spot.wait)
      .map((spot) => spot.query);
  const showInfo = (error = '') => put($('.map-info', el), mapInfo(spots(), { isSeeking, error, focusId }));
  const draw = () => {
    layer.clearLayers();
    const onScreen = visible().map((spot) => ({ ...spot, xy: map.latLngToLayerPoint(spot.at) }));
    const isSought = ({ p }) => p.id === toOpen;
    for (const group of clusters(onScreen)) {
      group.sort((a, b) => isSought(b) - isSought(a));
      const marker = faceMarker(group).addTo(layer);
      if (isSought(group[0])) marker.openPopup();
    }
  };
  const fit = () => {
    const all = visible().map((spot) => spot.at);
    const focused = visible().find(({ p }) => p.id === toOpen);
    if (focused) map.setView(focused.at, focused.exact ? GRAVE_ZOOM : TOWN_ZOOM, { animate: false });
    else if (all.length)
      map.fitBounds(all, {
        paddingTopLeft: [60, 120],
        paddingBottomRight: [60, 60],
        maxZoom: 13,
        animate: false,
      });
    else showPoland(map);
    draw();
  };
  const onFound = () => {
    if (!el.isConnected) return false;
    if (wasMoved) draw();
    else fit();
    showInfo();
    return true;
  };
  const seekPlaces = async () => {
    isSeeking = true;
    showInfo();
    let error = '';
    try {
      // When a place is not found, the next one of the same person takes its turn.
      for (let turn = 0; turn < PLACES_PER_PERSON && el.isConnected; turn++)
        await seek(waitingTexts(), onFound);
    } catch (reason) {
      console.warn(reason);
      error = tr`Some places could not be checked. Try again in a moment.`;
    }
    isSeeking = false;
    if (el.isConnected) showInfo(error);
  };

  // ---- Moving the map ----
  const showAll = () => {
    wasMoved = false;
    toOpen = null;
    fit();
  };
  const showPerson = (id) => {
    wasMoved = true;
    toOpen = id;
    fit();
  };
  const showTown = (town) => {
    wasMoved = true;
    showFoundTown(map, town);
  };

  for (const type of ['pointerdown', 'wheel'])
    box.addEventListener(
      type,
      () => {
        wasMoved = true;
        toOpen = null;
      },
      { passive: true },
    );
  onButtons(el, {
    person: (id) => {
      el.close();
      onPerson(id);
    },
  });
  let towns = [];
  connectSearch($('.find', el), {
    people: () => visible().map(({ p }) => p),
    onPick: showPerson,
    more: (text) =>
      html`<li>
        <button type="button" class="chip" data-find="${text}">
          ${icon('pin')}<span>${tr`Find the town “${text}”`}</span>
        </button>
      </li>`,
    handlers: {
      find: async (text, { list }) => {
        towns = await listTowns(list, text);
      },
      town: (i, { clear }) => {
        clear();
        showTown(towns[i]);
      },
    },
  });
  map.zoomControl.setPosition('bottomright'); // the search is at the top
  addFitButton(map, showAll);
  el.addEventListener('close', () => map.remove());
  map.on('zoomend', draw);
  showInfo();
  map.invalidateSize();
  fit();
  if (waitingTexts().length) seekPlaces();
}
