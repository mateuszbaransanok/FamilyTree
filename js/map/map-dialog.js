import { fullName, isDead } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { connectNarrowing, narrowingFields, segments, startingChoice } from '../person/narrowing.js';
import { peopleIn } from '../person/scope.js';
import { connectSearch, searchField } from '../person/search.js';
import { ALL } from '../tree/generations.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, onDoubleClick, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { createMap, showPoland } from './base-map.js';
import { faceMarker } from './face-markers.js';
import { loadLeaflet } from './leaflet.js';
import { addFitButton, showFoundTown } from './map-controls.js';
import { PLACES } from './place-kinds.js';
import { TOWN_ZOOM } from './pin-picker.js';
import { clusters, placeOf, recall, seek, townQuery } from './places.js';
import { listTowns } from './town-list.js';

const GRAVE_ZOOM = 16;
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
/**
 * `filter`: whom the map shows, `onFilter` gets every change of it. `state`: whom to show right away (`focusId`) and at which of their places
 * (`field`), or what the map showed before.
 */
export async function mapDialog(ix, { filter, onFilter, onPerson, state = {} }) {
  const { focusId, field } = state;
  await loadLeaflet();
  const choice = startingChoice(ix, filter, { place: state.place || 'last' });
  // Someone outside the filter is found by going back to everyone, as in the tree.
  if (focusId && !peopleIn(ix, choice).has(focusId)) {
    Object.assign(choice, { scope: null, range: ALL });
    onFilter({ chosen: choice.chosen, scope: null, range: ALL });
  }
  const el = dialog(
    html`<h2>Map</h2>
      ${narrowingFields(html`<div class="option extra"></div>`)}
      <div class="map-box">
        <div class="map"></div>
        ${searchField(icon('search'), tr`Person or town`)}
      </div>
      <div class="map-info"></div>`,
    { className: 'page map-dialog', name: 'map', stateOf },
  );
  const box = $('.map', el);
  const map = createMap(box);
  if (!map) return;
  const layer = L.layerGroup().addTo(map);
  let toOpen = state.view ? state.person : focusId;
  let wasMoved = !!state.view;
  let isSeeking = false;
  let round = 0; // a new choice of people starts a new search for places
  let people = [];

  const spots = () => {
    const known = recall();
    const wanted = choice.place === 'last' ? null : choice.place;
    return people.map((p) => ({ p, ...placeOf(p, known, wanted || (p.id === focusId ? field : null)) }));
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
  /** Every move loads the map again, so it waits until something is found outside the visible part. */
  const onFound = () => {
    const isOnScreen = visible().every(({ at }) => map.getBounds().contains(at));
    if (wasMoved || isOnScreen) draw();
    else fit();
    showInfo();
    return true;
  };
  const seekPlaces = async () => {
    round += 1;
    const mine = round;
    const isCurrent = () => el.isConnected && mine === round;
    isSeeking = waitingTexts().length > 0;
    showInfo();
    if (!isSeeking) return;
    let error = '';
    try {
      // When a place is not found, the next one of the same person takes its turn.
      for (let turn = 0; turn < PLACES_PER_PERSON && isCurrent(); turn++)
        await seek(waitingTexts(), () => isCurrent() && onFound());
    } catch (reason) {
      console.warn(reason);
      error = tr`Some places could not be checked. Try again in a moment.`;
    }
    if (!isCurrent()) return;
    isSeeking = false;
    if (!wasMoved) fit();
    showInfo(error);
  };

  /** `person`: one of those in the open bubble. */
  function stateOf() {
    const person = $('.leaflet-popup [data-person]', el)?.dataset.person;
    const view = map && wasMoved && { at: Object.values(map.getCenter()), zoom: map.getZoom() };
    return { place: choice.place, focusId, field, person, view };
  }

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
    person: onDoubleClick(onPerson),
  });
  let towns = [];
  connectSearch($('.map-box > .find', el), {
    ix: () => ix,
    people: () => visible().map(({ p }) => p),
    isByName: true, // the name of a place means the place itself, which the row below looks for
    onPick: showPerson,
    more: (text) =>
      !!townQuery(text) &&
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
  map.invalidateSize();
  let isFirst = true;
  connectNarrowing($('.choice', el), ix, choice, {
    onFilter,
    options: {
      place: () => put($('.extra', el), segments('place', tr`Place`, Object.entries(PLACES), choice.place)),
    },
    onChange: () => {
      people = [...peopleIn(ix, choice)]
        .map((id) => ix.byId.get(id))
        .filter((p) => choice.place !== 'cemetery' || isDead(p));
      map.invalidateSize(); // the chosen people take some of its height
      if (!isFirst) showAll();
      else if (state.view) {
        map.setView(state.view.at, state.view.zoom, { animate: false });
        draw();
      } else fit();
      isFirst = false;
      seekPlaces();
    },
  });
}
