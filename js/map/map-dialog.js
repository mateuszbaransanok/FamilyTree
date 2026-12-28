import { fullName, isDead } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { connectNarrowing, narrowingFields, segments } from '../person/narrowing.js';
import { peopleIn } from '../person/scope.js';
import { connectSearch, searchField } from '../person/search.js';
import { dialog } from '../ui/dialog.js';
import { $, html, onButtons, onDoubleClick, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { createMap, showPoland } from './base-map.js';
import { faceMarker } from './face-markers.js';
import { loadLeaflet } from './leaflet.js';
import { DEFAULTS, saveChoice, startingChoice } from './map-choice.js';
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
/** `files`: IDs of the files on the list, `selected`: people selected in the tree, `focusId`: whom to show right away, `field`: at which of their places. With nobody chosen the map shows everyone. */
export async function mapDialog(ix, { files, selected = [], onPerson, focusId, field }) {
  await loadLeaflet();
  const choice = startingChoice(ix, { files, selected, focusId });
  const el = dialog(
    html`<h2>Map</h2>
      ${narrowingFields(html`<div class="option extra"></div>`)}
      <div class="map-box">
        <div class="map"></div>
        ${searchField(icon('search'), tr`Person or town`)}
      </div>
      <div class="map-info"></div>`,
    { className: 'page map-dialog', name: 'map' },
  );
  const box = $('.map', el);
  const map = createMap(box);
  if (!map) return;
  const layer = L.layerGroup().addTo(map);
  let toOpen = focusId;
  let wasMoved = false;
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
  const onFound = () => {
    if (wasMoved) draw();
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
    showInfo(error);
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
    person: onDoubleClick((id) => {
      el.close();
      onPerson(id);
    }),
  });
  let towns = [];
  connectSearch($('.map-box > .find', el), {
    people: () => visible().map(({ p }) => p),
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
  let isDrawn = false;
  connectNarrowing($('.choice', el), ix, choice, {
    defaults: DEFAULTS,
    options: {
      place: () => put($('.extra', el), segments('place', tr`Place`, Object.entries(PLACES), choice.place)),
    },
    onChange: () => {
      if (isDrawn) saveChoice(choice);
      isDrawn = true;
      people = [...peopleIn(ix, choice.chosen, choice.scope)]
        .map((id) => ix.byId.get(id))
        .filter((p) => choice.place !== 'cemetery' || isDead(p));
      map.invalidateSize(); // the chosen people take some of its height
      if (people.some(({ id }) => id === toOpen)) fit();
      else showAll();
      seekPlaces();
    },
  });
}
