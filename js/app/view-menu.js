// The choice of how the family is drawn, opened from the bottom bar.
import { tr } from '../i18n/i18n.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const VIEWS = {
  tree: {
    icon: 'treeView',
    name: tr`Tree`,
    about: tr`Couples and their children. Branches can be collapsed.`,
  },
  timeline: {
    icon: 'timeline',
    name: tr`Timeline`,
    about: tr`Everyone at once, by year of birth. The oldest are at the bottom.`,
  },
};

const option =
  (current) =>
  ([key, view]) =>
    html`<li>
      <button class="chip" data-view="${key}" aria-current="${String(key === current)}">
        ${icon(view.icon)}<span>${view.name}<small>${view.about}</small></span
        >${key === current && icon('check')}
      </button>
    </li>`;

export const viewButton = () =>
  html`<button data-views popovertarget="view-menu" aria-label="View" title="Choose the type of the chart">
    ${icon('treeView')}<span class="label">View</span>
  </button>`;

export const viewMenu = () => html`<ul class="view-menu" id="view-menu" popover></ul>`;

export const drawViewButton = (mode) =>
  put($('[data-views]'), html`${icon(VIEWS[mode].icon)}<span class="label">View</span>`);

/** `onPick` gets the key of the view. */
export function connectViewMenu(tree, onPick) {
  const button = $('[data-views]');
  const menu = $('.view-menu');
  menu.addEventListener('beforetoggle', ({ newState }) => {
    if (newState !== 'open') return;
    put(menu, Object.entries(VIEWS).map(option(tree.mode)));
    const { left, top } = button.closest('.toolbar').getBoundingClientRect();
    menu.style.left = `${left}px`;
    menu.style.bottom = `${innerHeight - top + 8}px`;
  });
  onButtons(menu, {
    view: (mode) => {
      menu.hidePopover();
      onPick(mode);
    },
  });
}
