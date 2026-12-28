// The menus opened from the bottom bar: how the family is drawn, and whom the timeline shows.
import { tr } from '../i18n/i18n.js';
import { SCOPES } from '../person/scope.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const VIEWS = {
  timeline: {
    icon: 'timeline',
    name: tr`Timeline`,
    about: tr`Everyone by year of birth`,
  },
  tree: {
    icon: 'treeView',
    name: tr`Tree`,
    about: tr`Couples and their children`,
  },
};

const EVERYONE = 'everyone';
const TIMELINE_SCOPES = {
  [EVERYONE]: { icon: 'people', name: tr`Everyone`, about: tr`All families in the open files` },
  ...SCOPES,
};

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
  html`<button data-views popovertarget="view-menu" aria-label="View" title="Choose the type of the chart">
    ${icon('timeline')}<span class="label">View</span>
  </button>`;

export const scopeButton = () =>
  html`<div class="scoping" hidden>
    <hr />
    <button
      data-scopes
      popovertarget="scope-menu"
      title="Choose which relatives of the selected people to show"
    >
      ${icon('people')}<span class="label"></span>
    </button>
    <button class="marked-count" data-unmark title="Deselect everyone">
      ${icon('person')}<b></b>${icon('close')}
    </button>
  </div>`;

export const barMenus = () =>
  html`<ul class="bar-menu" id="view-menu" popover></ul>
    <ul class="bar-menu" id="scope-menu" popover></ul>`;

/** The scope and the count are there only while someone is marked, which is possible on the timeline. */
export function drawBarButtons({ mode, scope, group }) {
  put($('[data-views]'), html`${icon(VIEWS[mode].icon)}<span class="label">View</span>`);
  $('.scoping').hidden = !group.length;
  const button = $('[data-scopes]');
  const name = scope ? SCOPES[scope].name : tr`Scope`;
  button.classList.toggle('on', !!scope);
  button.setAttribute('aria-label', scope ? `${tr`Scope`}: ${name}` : name);
  put(button, html`${icon(TIMELINE_SCOPES[scope || EVERYONE].icon)}<span class="label">${name}</span>`);
  const marked = $('.marked-count');
  marked.setAttribute('aria-label', tr`Selected: ${group.length}. Deselect everyone`);
  $('b', marked).textContent = group.length;
}

/** `side`: the edge of the bar above which the menu stands. */
function connectMenu(name, options, { side, current, onPick }) {
  const menu = $(`#${name}-menu`);
  menu.addEventListener('beforetoggle', ({ newState }) => {
    if (newState !== 'open') return;
    put(menu, Object.entries(options).map(option(name, current())));
    const { left, right, top } = $(`[popovertarget="${menu.id}"]`)
      .closest('.toolbar')
      .getBoundingClientRect();
    menu.style[side] = `${side === 'left' ? left : document.documentElement.clientWidth - right}px`;
    menu.style.bottom = `${innerHeight - top + 8}px`;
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
  connectMenu('scope', TIMELINE_SCOPES, {
    side: 'right',
    current: () => tree.scope || EVERYONE,
    onPick: (key) => onScope(key === EVERYONE ? null : key),
  });
}
