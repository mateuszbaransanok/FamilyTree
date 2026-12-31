import { config } from '../config.js';
import { tr } from '../i18n/i18n.js';
import { loadLeaflet } from '../map/leaflet.js';
import { connectSearch, searchField } from '../person/search.js';
import { TreeView } from '../tree/tree-view.js';
import { crossfade } from '../ui/crossfade.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { fitBar } from '../ui/fit-bar.js';
import { icon } from '../ui/icons.js';
import { busy } from '../ui/feedback.js';
import { refreshByPull, refreshMark } from '../ui/pull-refresh.js';
import { closeBySwipe } from '../ui/swipe-down.js';
import { connectEditBar } from './edit-bar.js';
import { preferenceButtons, widthButton } from './preferences.js';
import { generationsButton } from './generations-menu.js';
import { followTyping } from './typing.js';
import { followActions } from './undo.js';
import { visit } from './visits.js';
import { connectWindows } from './windows.js';
import { barMenus, connectBarMenus, drawBarButtons, scopeButton, viewButton } from './view-menu.js';

const menuButton = (name, iconName, label) =>
  html`<button data-${name} title="${label}" aria-label="${label}">
    ${icon(iconName)}<span class="label">${label}</span>
  </button>`;

const REPOSITORY_NAME = 'GitHub'; // the same in every language
const REPOSITORY = 'https://github.com/mateuszbaransanok/FamilyTree';

const repositoryLink = () =>
  html`<a href="${REPOSITORY}" target="_blank" rel="noopener" title="The code of this site">
    ${icon('github')}<span class="label">${REPOSITORY_NAME}</span>
  </a>`;

const windowButtons = () =>
  html`${menuButton('files', 'table', tr`Files`)} ${menuButton('map', 'pin', tr`Map`)}
  ${menuButton('stats', 'chart', tr`Statistics`)} ${menuButton('picture', 'picture', tr`Picture`)}`;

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
        ${preferenceButtons()} ${widthButton()} ${menuButton('help', 'help', tr`Help`)} ${repositoryLink()}
        <hr />
        ${menuButton('out', 'out', tr`Sign out`)}
      </div>
    </div>
    ${refreshMark()}
  </header>`;

/** What the buttons of the bottom bar do depends on the view. */
const toolbar = () =>
  html`<div class="floating toolbar" role="toolbar" aria-label="Tree view">
    ${viewButton()}
    <hr />
    <div class="zoom">
      <button class="icon" data-zoom-out aria-label="Zoom out" title="Zoom out">${icon('minus')}</button>
      <output data-percent aria-label="Zoom level">100%</output>
      <button class="icon" data-zoom-in aria-label="Zoom in" title="Zoom in">${icon('plus')}</button>
    </div>
    <button class="icon" data-fit aria-label="Show everything" title="Show everything">${icon('fit')}</button>
    <hr />
    ${generationsButton()} ${scopeButton()}
  </div>`;

function createTree(app) {
  let shown = '';
  const tree = new TreeView($('.tree'), {
    onPerson: (id) => {
      const isOpen = id === tree.selected && !app.panel.hidden;
      app.leaving(() => (isOpen ? app.closeCard() : app.open(id)));
    },
    onGroup: (count) => {
      const now = [tree.scope, count].join();
      if (now === shown) return;
      shown = now;
      app.drawViewControls();
    },
    onRange: () => app.drawViewControls(),
    onZoom: (scale) => {
      $('[data-percent]').textContent = `${Math.round(scale * 100)}%`;
    },
    marksOf: (id) => ({
      needsFix: [app.live.conflicts, app.live.wrongDates, app.live.alike].some((marked) => marked.has(id)),
      change: app.live.marks.get(id),
      isLocked: app.isEditing && !app.access.editable.has(id),
    }),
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
        ${barMenus()}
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
    onClose: () => app.leaving(() => app.closeCard()),
  });
  const main = $('main');
  followActions(main, app);
  followTyping(main, app, () => app.showChanges());
  const tree = createTree(app);
  const fitOverlay = fitBar($('.overlay'), ['full', 'icons', 'compact']);
  app.drawViewControls = () => {
    drawBarButtons(tree);
    fitOverlay();
  };
  onButtons($('.toolbar'), {
    zoomOut: () => tree.zoom(0.8),
    zoomIn: () => tree.zoom(1.25),
    fit: () => tree.fit(),
    unmark: () => visit(app, () => tree.changeGroup([])),
  });
  const changeView = (change) =>
    visit(app, () => {
      change();
      app.drawViewControls();
    });
  connectBarMenus(tree, {
    onView: (mode) => crossfade(() => changeView(() => tree.setMode(mode))),
    onScope: (scope) => changeView(() => tree.setScope(scope)),
  });
  connectWindows(app);
  const topBar = $('.top');
  const items = $('.menu-items');
  onButtons(topBar, {
    whole: () =>
      app.leaving(() => {
        visit(app, () => app.showEveryone());
        return busy(null, () => app.refreshFiles());
      }),
    ...Object.fromEntries(
      ['files', 'map', 'stats', 'picture', 'help'].map((name) => [name, () => app.showWindow(name)]),
    ),
    out: () => app.outsideEdit(() => app.askToSignOut()),
    me: () => app.leaving(() => app.showMe()),
  });
  items.addEventListener('click', ({ target }) => target.closest('button, a') && items.hidePopover());
  fitBar(topBar, ['full', 'icons', 'menu'], () => items.hidePopover());
  // Never settles, because the page is about to go away.
  refreshByPull(topBar, () => app.outsideEdit(() => new Promise(() => location.reload())));
  connectSearch($('.find'), {
    ix: () => app.ix,
    people: () => [...app.ix.byId.values()],
    isHidden: (id) => !tree.visibleIds().includes(id),
    onPick: (id) => app.leaving(() => app.goTo(id, { isFocusMoving: true })),
  });
  app.placeBackdrop($('.tree'));
  loadLeaflet(); // in advance, so that the map opens at once
  return tree;
}
