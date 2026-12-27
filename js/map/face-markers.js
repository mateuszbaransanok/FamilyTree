import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { avatar } from '../ui/avatar.js';
import { html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { directionsUrl } from './links.js';
import { PIN_OF, placeMark } from './place-kinds.js';

const FACE = 44;
const OVERLAP = 10;
const POINTER = 9;
const MAX_FACES = 3;

const element = (content) => put(document.createElement('div'), content);
const average = (numbers) => numbers.reduce((sum, x) => sum + x, 0) / numbers.length;

function groupIcon(group) {
  const more = group.length - MAX_FACES;
  const count = Math.min(group.length, MAX_FACES + 1);
  const width = FACE + (FACE - OVERLAP) * (count - 1);
  const faces = group
    .slice(0, MAX_FACES)
    .map(({ p, dead, field }) => html`<span class="${PIN_OF[field]} ${dead && 'dead'}">${avatar(p)}</span>`);
  const kinds = new Set(group.map(({ field }) => PIN_OF[field]));
  const shared = kinds.size === 1 ? [...kinds][0] : ''; // the tip has a colour only when all the places are of one kind
  return L.divIcon({
    className: `face-pin ${shared}`,
    iconSize: [width, FACE],
    iconAnchor: [width / 2, FACE + POINTER],
    popupAnchor: [0, -FACE - 6],
    html: element(html`${faces}${more > 0 && html`<b>+${more}</b>`}`),
  });
}

const directions = (at) => {
  const label = tr`Directions to the grave`;
  return html`<a
    class="pill round plain"
    href="${directionsUrl(at)}"
    target="_blank"
    rel="noopener"
    title="${label}"
    aria-label="${label}"
    >${icon('directions')}</a
  >`;
};

/** The same row as on other lists: a double click on the person finds them in the tree. */
const popupEntry = ({ p, at, field, text, exact }) =>
  html`<li>
    <button type="button" class="chip" data-person="${p.id}">
      ${avatar(p)}<span
        ><b>${fullName(p)}</b><small>${lifespan(p)}</small><small>${placeMark(field, text)}</small></span
      >
    </button>
    ${exact && directions(at)}
  </li>`;

export function faceMarker(group) {
  const names = group.map(({ p }) => fullName(p)).join(', ');
  const center = [0, 1].map((axis) => average(group.map(({ at }) => at[axis])));
  return L.marker(center, { icon: groupIcon(group), title: names, alt: names }).bindPopup(
    element(
      html`<ul class="popup">
          ${group.map(popupEntry)}
        </ul>
        <p class="hint">Double click a person to find them in the tree.</p>`,
    ),
    { maxHeight: 260, minWidth: 260, closeButton: false, autoPanPaddingTopLeft: [8, 64] },
  );
}
