import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { LABELS } from '../person/labels.js';
import { avatar } from '../ui/avatar.js';
import { html, put } from '../ui/dom.js';
import { directionsUrl, searchUrl } from './links.js';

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
    .map(({ p, dead }) => html`<span class="${dead && 'dead'}">${avatar(p)}</span>`);
  return L.divIcon({
    className: 'face-pin',
    iconSize: [width, FACE],
    iconAnchor: [width / 2, FACE + POINTER],
    popupAnchor: [0, -FACE - 6],
    html: element(html`${faces}${more > 0 && html`<b>+${more}</b>`}`),
  });
}

const externalLink = (url, label) => html`<a href="${url}" target="_blank" rel="noopener">${label}</a>`;

const popupEntry = ({ p, at, field, text, exact }) =>
  html`<div>
    <button class="link" data-person="${p.id}">${fullName(p)}</button
    ><small
      >${[lifespan(p), [LABELS[field], text].filter(Boolean).join(': ')].filter(Boolean).join(' · ')}</small
    >${
      exact
        ? externalLink(directionsUrl(at), tr`Directions to the grave`)
        : externalLink(searchUrl(text), tr`Open in Google Maps`)
    }
  </div>`;

export function faceMarker(group) {
  const names = group.map(({ p }) => fullName(p)).join(', ');
  const center = [0, 1].map((axis) => average(group.map(({ at }) => at[axis])));
  return L.marker(center, { icon: groupIcon(group), title: names, alt: names }).bindPopup(
    element(html`<div class="popup">${group.map(popupEntry)}</div>`),
    { maxHeight: 220, autoPanPaddingTopLeft: [8, 64] },
  );
}
