import { config } from '../config.js';
import { filesDialog } from '../files/files-dialog.js';
import { tr } from '../i18n/i18n.js';
import { loadLeaflet } from '../map/leaflet.js';
import { connectSearch, searchField } from '../person/search.js';
import { TreeView } from '../tree/tree-view.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { fitBar } from '../ui/fit-bar.js';
import { icon } from '../ui/icons.js';
import { busy } from '../ui/feedback.js';
import { refreshByPull, refreshMark } from '../ui/pull-refresh.js';
import { closeBySwipe } from '../ui/swipe-down.js';
import { connectEditBar } from './edit-bar.js';
import { infoDialog } from './info-dialog.js';
import { preferenceButtons } from './preferences.js';
import { followActions } from './undo.js';
import { connectViewMenu, drawViewButton, viewButton, viewMenu } from './view-menu.js';

const menuButton = (name, iconName, label) =>
  html`<button data-${name} title="${label}" aria-label="${label}">
    ${icon(iconName)}<span class="label">${label}</span>
  </button>`;

const windowButtons = () =>
  html`${menuButton('files', 'table', tr`Files`)} ${menuButton('map', 'pin', tr`Map`)}
  ${menuButton('stats', 'chart', tr`Statistics`)}`;

/** The windows are on the bar, and where they do not fit, at the top of the menu. */
const topbar = () =>
  html`<header class="top">
    <button class="brand" data-whole title="Show the whole tree and refresh the files">
      <img class="logo" src="img/logo.svg" alt="" />
      <h1>${config.siteName}</h1>
    </button>
    <nav class="menu windows" aria-label="Windows">${windowButtons()}</nav>
    ${searchField(icon('search'), tr`Find a person`)}
    <div class="menu">
      <button class="account" popovertarget="menu-items" title="Menu" aria-label="Menu">
        ${icon('menu')}<span class="face"></span>
      </button>
      <div class="menu-items" id="menu-items" popover>
        <button class="me" data-me></button>
        <div class="windows">${windowButtons()}</div>
        ${preferenceButtons()} ${menuButton('help', 'help', tr`Help`)}
        <hr />
        ${menuButton('out', 'out', tr`Sign out`)}
      </div>
    </div>
    ${refreshMark()}
  </header>`;

/** What the buttons of the bottom bar do depends on the view. */
const HINTS = {
  tree: {
    fold: tr`Hide the last visible generation`,
    unfold: tr`Show one more generation for everyone`,
    single: tr`Opening one branch collapses all others at the same level`,
  },
  timeline: {
    fold: tr`Hide the generation furthest from the selected people`,
    unfold: tr`Show one more generation of ancestors and descendants`,
    single: tr`Only the ancestors and descendants of the selected people`,
  },
};

const toolbar = () =>
  html`<div class="floating toolbar" role="toolbar" aria-label="Tree view">
    ${viewButton()}
    <hr />
    <div class="zoom">
      <button class="icon" data-zoom-out aria-label="Zoom out" title="Zoom out">${icon('minus')}</button>
      <output aria-label="Zoom level">100%</output>
      <button class="icon" data-zoom-in aria-label="Zoom in" title="Zoom in">${icon('plus')}</button>
    </div>
    <button class="icon" data-fit aria-label="Fit to screen" title="Fit to screen">${icon('fit')}</button>
    <hr />
    <button data-fold aria-label="Collapse" title="${HINTS.tree.fold}">
      ${icon('fold')}<span class="label">Collapse</span>
    </button>
    <button data-unfold aria-label="Expand" title="${HINTS.tree.unfold}">
      ${icon('unfold')}<span class="label">Expand</span>
    </button>
    <hr />
    <button data-single role="switch" aria-checked="false" aria-label="Compact" title="${HINTS.tree.single}">
      ${icon('branch')}<span class="label">Compact</span>
    </button>
  </div>`;

function createTree(app) {
  const tree = new TreeView($('.tree'), {
    onPerson: (id) => {
      if (id !== tree.selected || app.panel.hidden) app.leaving(() => app.open(id));
    },
    onRoot: (id) => app.leaving(() => app.climb(id)),
    onGroup: (id, options) => app.selectMore(id, options),
    onPicking: (count) => {
      const bar = $('.picking-bar');
      bar.hidden = !count;
      $('output', bar).textContent = tr`Selected: ${count}`;
    },
    isCovered: () => !app.isWide || app.panel.hidden,
    onFolds: ({ canFold, canUnfold }) => {
      $('[data-fold]').disabled = !canFold;
      $('[data-unfold]').disabled = !canUnfold;
    },
    onZoom: (scale) => {
      $('.toolbar output').textContent = `${Math.round(scale * 100)}%`;
    },
    marksOf: (id) => ({ hasConflict: app.live.conflicts.has(id), change: app.live.marks.get(id) }),
  });
  return tree;
}

/** Draws the top bar, the tree and the place for the person card. */
export function renderShell(app) {
  put(
    app.root,
    html`${topbar()}
      <main>
        <div
          class="tree"
          tabindex="0"
          aria-label="Family tree. Arrow keys move it, plus and minus zoom."
        ></div>
        <div class="overlay">${toolbar()}</div>
        <div class="picking-bar" hidden>
          <div class="floating toolbar">
            <output></output>
            <button class="icon" data-unpick aria-label="Deselect everyone" title="Deselect everyone">
              ${icon('close')}
            </button>
          </div>
        </div>
        ${viewMenu()}
        <div class="edit-bar" hidden></div>
        <aside class="panel" hidden aria-label="Person card"></aside>
      </main>`,
  );
  app.panel = $('.panel');
  app.editBar = $('.edit-bar');
  connectEditBar(app.editBar, app);
  closeBySwipe(app.panel, {
    handle: '.card-top',
    isActive: () => !app.isWide,
    onClose: () => app.leaving(() => app.closePanel({ force: true })),
  });
  const main = $('main');
  followActions(main, app);
  const tree = createTree(app);
  app.drawViewControls = () => {
    drawViewButton(tree.mode);
    for (const [name, hint] of Object.entries(HINTS[tree.mode])) $(`.toolbar [data-${name}]`).title = hint;
    $('.toolbar [data-single]').setAttribute('aria-checked', tree.single);
  };
  onButtons($('.toolbar'), {
    zoomOut: () => tree.zoom(0.8),
    zoomIn: () => tree.zoom(1.25),
    fit: () => tree.fit(),
    fold: () => tree.foldLast(),
    unfold: () => tree.unfoldNext(),
    single: () => {
      tree.setSingle(!tree.single);
      app.drawViewControls();
    },
  });
  onButtons($('.picking-bar'), { unpick: () => tree.select(null) });
  connectViewMenu(tree, (mode) => {
    tree.setMode(mode);
    app.drawViewControls();
  });
  const windows = {
    files: () => app.outsideEdit(() => filesDialog(app)),
    map: () => app.leaving(() => app.showMap()),
    stats: () => app.leaving(() => app.showStats()),
    help: () => infoDialog(),
  };
  app.showWindow = (name) => (windows[name] ? windows[name]() : infoDialog(name));
  const topBar = $('.top');
  const items = $('.menu-items');
  onButtons(topBar, {
    whole: () =>
      app.leaving(() => {
        app.showEveryone();
        return busy(null, () => app.refreshFiles());
      }),
    ...windows,
    out: () => app.outsideEdit(() => app.askToSignOut()),
    me: () => app.leaving(() => app.showMe()),
  });
  items.addEventListener('click', ({ target }) => target.closest('button') && items.hidePopover());
  fitBar(topBar, ['full', 'icons', 'menu', 'menu-logo'], () => items.hidePopover());
  fitBar($('.overlay'), ['full', 'icons', 'compact']);
  // Never settles, because the page is about to go away.
  refreshByPull(topBar, () => app.outsideEdit(() => new Promise(() => location.reload())));
  connectSearch($('.find'), {
    people: () => [...app.ix.byId.values()],
    onPick: (id) => app.leaving(() => app.goTo(id)),
  });
  app.placeBackdrop($('.tree'));
  loadLeaflet(); // in advance, so that the map opens at once
  return tree;
}
