// The menus opened from the bottom bar: how the family is drawn, and whom it shows.
import { tr } from '../i18n/i18n.js';
import { EVERYONE, SCOPE_CHOICES, scopeFrom } from '../person/scope.js';
import { VIEWS } from '../tree/views.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { connectGenerations, drawGenerationsButton, generationsMenu } from './generations-menu.js';

const MARGIN = 8; // around a menu, as in its --width

const option =
  (name, current) =>
  ([key, choice]) =>
    html`<li>
      <button class="chip" data-${name}="${key}" aria-current="${String(key === current)}">
        ${choice.icon && icon(choice.icon)}<span>${choice.name}<small>${choice.about}</small></span
        >${key === current && icon('check')}
      </button>
    </li>`;

export const viewButton = () =>
  html`<button data-views popovertarget="view-menu" title="Choose the type of the chart"></button>`;

export const scopeButton = () =>
  html`<div class="scoping" hidden>
    <hr />
    <button
      data-scopes
      popovertarget="scope-menu"
      title="Choose which relatives of the selected people to show"
    ></button>
    <button class="marked-count" data-unmark title="Deselect everyone">
      ${icon('person')}<b></b>${icon('close')}
    </button>
  </div>`;

export const barMenus = () =>
  html`<ul class="bar-menu" id="view-menu" popover></ul>
    <ul class="bar-menu" id="scope-menu" popover></ul>
    ${generationsMenu()}`;

/** A button that opens a menu shows what is chosen there. */
function drawChoice(button, title, { icon: name, name: label }) {
  button.setAttribute('aria-label', `${title}: ${label}`);
  put(button, html`${icon(name)}<span class="label">${label}</span>`);
}

/** The scope and the count are there only while someone is marked. */
export function drawBarButtons(tree) {
  const { mode, scope, group } = tree;
  drawChoice($('[data-views]'), tr`View`, VIEWS[mode]);
  drawChoice($('[data-scopes]'), tr`Scope`, SCOPE_CHOICES[scope || EVERYONE]);
  if (tree.layout) drawGenerationsButton(tree);
  $('.scoping').hidden = !group.length;
  const marked = $('.marked-count');
  marked.setAttribute('aria-label', tr`Selected: ${group.length}. Deselect everyone`);
  $('b', marked).textContent = group.length;
}

/** Puts the menu above the bar with its button, at one `side` of it, but never beyond the screen: on a phone the bar can be shorter than the menu. */
function placeMenu(menu, side) {
  const { left, right, top } = $(`[popovertarget="${menu.id}"]`).closest('.toolbar').getBoundingClientRect();
  const inset = side === 'left' ? left : document.documentElement.clientWidth - right;
  menu.style[side] = `min(${inset}px, 100vw - var(--width) - ${MARGIN}px)`;
  menu.style.bottom = `${innerHeight - top + MARGIN}px`;
  menu.style.maxHeight = `${top - 2 * MARGIN}px`;
}

/** `side`: see placeMenu(). */
function connectMenu(name, options, { side, current, onPick }) {
  const menu = $(`#${name}-menu`);
  menu.addEventListener('beforetoggle', ({ newState }) => {
    if (newState !== 'open') return;
    put(menu, Object.entries(options).map(option(name, current())));
    placeMenu(menu, side);
  });
  onButtons(menu, {
    [name]: (key) => {
      menu.hidePopover();
      onPick(key);
    },
  });
}

export function connectBarMenus(tree, { onView, onScope }) {
  connectMenu('view', VIEWS, { side: 'left', current: () => tree.mode, onPick: onView });
  connectGenerations(tree, { onOpen: (menu) => placeMenu(menu, 'left') });
  connectMenu('scope', SCOPE_CHOICES, {
    side: 'right',
    current: () => tree.scope || EVERYONE,
    onPick: (key) => onScope(scopeFrom(key)),
  });
}
