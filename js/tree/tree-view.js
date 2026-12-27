import { relations } from '../family/kin.js';
import { tr } from '../i18n/i18n.js';
import { $, $$, html, put } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { treeCard } from './card.js';
import { lastOpen, nextClosed, otherBranches } from './folding.js';
import { H, foldKey, layout } from './layout.js';
import { MAX_CARDS, plan } from './plan.js';
import { hasPerson, nextPlace } from './places.js';
import { pressHandler } from './presses.js';
import { Viewport } from './viewport.js';

const MIN_FIT = 0.2;
/** With a single person, names should be readable right away. */
const MIN_FIT_FOCUSED = 0.5;
const EDGE = 16;
const TOOLBAR = 84;
const EDIT_BAR = 76;

/** The smallest shift that fits a segment in the window. */
function shiftInto(from, to, size) {
  if (to > size - EDGE) return size - EDGE - to;
  return from < EDGE ? EDGE - from : 0;
}

export class TreeView {
  constructor(el, { onPerson, onRoot, onZoom, onFolds, isCovered, marksOf }) {
    Object.assign(this, { el, onFolds, onRoot, marksOf });
    this.open = new Map();
    this.single = false;
    this.cards = new Map();
    this.markups = new WeakMap();
    put(
      el,
      html`<div class="world">
        <svg class="links"></svg>
        <div class="nodes"></div>
      </div>`,
    );
    this.links = $('.links', el);
    this.box = $('.nodes', el);
    this.view = new Viewport(el, $('.world', el), onZoom);
    this.presses = pressHandler({
      onSingle: (id) => this.ix.byId.has(id) && onPerson(id),
      onDouble: (id) => (id === this.focus ? onPerson(id) : onRoot(id)),
      isCovered,
    });
    new ResizeObserver(() => el.isConnected && this.refit()).observe(el);
    el.addEventListener('click', (event) => this.click(event));
  }

  isOpen = (key) => this.open.get(key) ?? !this.plan.shut.has(key);

  // ---- Data and selection ----
  /** `home`: the person whose family stands first on the left. */
  setData(ix, home) {
    Object.assign(this, { ix, home });
    this.captions = relations(ix, this.selected);
    this.arrange();
  }

  /** The selected person stays in the same place on screen, unless the whole tree fits itself to the window. */
  update(ix, { home, selected, focus }) {
    const place = () => this.layout?.nodes.find(hasPerson(selected));
    const before = place();
    Object.assign(this, { selected, focus });
    this.setData(ix, home);
    if (!this.layout) return;
    const { fitted, scale } = this.view;
    this.render();
    const after = before && place();
    if (fitted) this.refit();
    else if (after) this.view.move((before.x - after.x) * scale, (before.y - after.y) * scale);
  }

  select(id) {
    this.selected = id;
    this.captions = relations(this.ix, id);
    this.drawSelection();
  }

  /** The ring, and who someone is to the selected person. No captions without a selection. */
  drawSelection() {
    for (const tile of $$('.tile', this.box)) {
      const face = $('.who', tile);
      const caption = $('.caption', tile);
      const { person } = face.dataset;
      face.classList.toggle('sel', person === this.selected);
      const text = this.captions.get(person) || '';
      if (caption.textContent !== text) caption.textContent = caption.title = text;
    }
  }

  /** Settles the roots. Collapsing branches does not change them, so the trees do not jump. */
  arrange() {
    this.plan = plan(this.ix, this.focus, this.home);
  }

  /** The tree of one person, or without them everyone at once. */
  setFocus(id = null) {
    this.focus = id;
    this.open.clear();
    this.arrange();
    if (this.single) this.keepOneBranch();
    this.render();
    this.fit(this.minFit());
  }

  // ---- Drawing ----
  render({ anchor } = {}) {
    if (!this.plan) return;
    const byKey = (key) => key && this.layout?.nodes.find((node) => node.key === key);
    const before = byKey(anchor);
    this.layout = layout(this.ix, this.plan.roots, this.isOpen);
    this.drawCards();
    put(
      this.links,
      this.layout.links.map(({ d, ghost }) => html`<path d="${d}" class="${ghost && 'ghost'}" />`),
    );
    this.onFolds({
      canFold: lastOpen(this.layout).length > 0,
      canUnfold: nextClosed(this.layout).length > 0,
    });
    const after = before && byKey(anchor);
    if (after) {
      // The clicked card stays in the same place on screen.
      const { scale } = this.view;
      this.view.move((before.x - after.x) * scale, (before.y - after.y) * scale, true);
    } else this.view.apply(false);
  }

  /** Cards that look the same are left alone, because loading all the photos again takes the longest. */
  drawCards() {
    const { nodes } = this.layout;
    const visible = new Set(nodes.map((node) => node.key));
    for (const [key, el] of this.cards) {
      if (visible.has(key)) continue;
      el.remove();
      this.cards.delete(key);
    }
    for (const node of nodes) {
      let el = this.cards.get(node.key);
      if (!el) {
        el = document.createElement('article');
        el.dataset.key = node.key;
        this.cards.set(node.key, el);
        this.box.append(el);
      }
      el.className = node.ghost ? 'card ghost' : 'card';
      el.style.transform = `translate(${node.x - node.cw / 2}px,${node.y}px)`;
      const markup = String(treeCard(this.ix, node, this.marksOf));
      if (this.markups.get(el) === markup) continue;
      this.markups.set(el, markup);
      el.innerHTML = markup;
    }
    this.drawSelection();
  }

  // ---- Clicks ----
  click(event) {
    const isKeyboard = event.detail === 0;
    if (this.view.wasDragged && !isKeyboard) return;
    const fold = event.target.closest('[data-toggle]');
    const face = event.target.closest('[data-person]');
    const isGhost = face?.closest('.ghost');
    if (face && !isGhost) this.presses.press(face.dataset.person);
    else this.presses.cancel();
    // Someone used to double clicks must not climb two generations at once.
    if (isGhost && event.detail < 2) this.onRoot(face.dataset.person);
    if (fold) this.toggle(fold.dataset.toggle, fold.closest('.card').dataset.key);
  }

  /** Collapses or expands the children of one couple. */
  toggle(key, card) {
    this.view.fitted = false;
    const node = this.layout.nodes.find((n) => n.key === card);
    const isClosing = node.folds.find((fold) => fold.key === key).open;
    if (isClosing) this.open.set(key, false);
    else if (this.single) {
      this.open.set(key, true);
      this.keepOneBranch(node.id, key);
    } else if (!this.unfold([key])) return;
    this.render({ anchor: card });
    if (!isClosing) this.showChildren(card);
    $(`[data-toggle="${CSS.escape(key)}"]`, this.cards.get(card))?.focus({ preventScroll: true });
  }

  /** Moves the tree so that the open card and its children fit on screen. */
  showChildren(card) {
    const node = this.layout.nodes.find((n) => n.key === card);
    if (!node) return;
    const { view } = this;
    const { w, h } = view.size();
    const toX = (x) => x * view.scale + view.x;
    const toY = (y) => y * view.scale + view.y;
    const spanOf = (nodes) => [
      Math.min(...nodes.map((n) => toX(n.x - n.cw / 2))),
      Math.max(...nodes.map((n) => toX(n.x + n.cw / 2))),
    ];
    let span = spanOf([node, ...node.kids]);
    // When not everything fits, the card itself matters more.
    if (span[1] - span[0] > w - EDGE * 2) span = spanOf([node]);
    const hidden = node.kids.length ? EDIT_BAR - toY(node.kids[0].y) : 0;
    const down = Math.max(0, Math.min(hidden, h - TOOLBAR - toY(node.y + H)));
    const dx = shiftInto(...span, w);
    if (dx || down) view.move(dx, down, true);
  }

  // ---- Collapsing whole generations ----
  hasTooManyCards() {
    return layout(this.ix, this.plan.roots, this.isOpen).nodes.length > MAX_CARDS;
  }

  /** Opens couples as long as the tree stays within the card limit. Otherwise changes nothing and returns false. */
  unfold(keys) {
    const before = new Map(this.open);
    keys.forEach((key) => this.open.set(key, true));
    if (!this.hasTooManyCards()) return true;
    this.open = before;
    toast(
      tr`At most ${MAX_CARDS} cards are shown at once to keep the page fast. Collapse some branches or double-click the person you want to start from.`,
      'note',
    );
    return false;
  }

  foldLast() {
    lastOpen(this.layout).forEach((key) => this.open.set(key, false));
    this.render();
    this.fit();
  }

  unfoldNext() {
    if (!this.unfold(nextClosed(this.layout))) return;
    this.render();
    this.fit();
  }

  /** "One at a time" immediately collapses everything except the path to the selected person and their children. */
  setSingle(isOn) {
    this.single = isOn;
    if (!isOn) return;
    this.keepOneBranch();
    this.render();
    this.fit();
  }

  keepOneBranch(id = this.selected || this.home, key = undefined) {
    const now = layout(this.ix, this.plan.roots, this.isOpen);
    const isWanted = (node) =>
      key ? node.folds.some((fold) => fold.key === key) : !node.ghost && hasPerson(id)(node);
    const node =
      now.nodes.find((n) => n.id === id && isWanted(n)) || now.nodes.find(isWanted) || now.nodes[0];
    const kept = key || node.folds.find((fold) => fold.open)?.key;
    otherBranches(now, node, kept).forEach((k) => this.open.set(k, false));
  }

  // ---- Searching and fitting ----
  /** The path from the root to a person or their partner. */
  pathTo(id) {
    const goals = new Set([id, ...this.ix.partners(id)]);
    const cameFrom = new Map(this.plan.roots.map((root) => [root, null]));
    for (const x of cameFrom.keys()) {
      if (goals.has(x)) {
        const path = [];
        for (let y = x; y; y = cameFrom.get(y)) path.unshift(y);
        return path;
      }
      for (const child of this.ix.children(x)) if (!cameFrom.has(child)) cameFrom.set(child, x);
    }
    return [];
  }

  /** Expands the path to a person. `isNext`: move on to another place they stand in. Returns false when they are not in the current view. */
  reveal(id, { isNext = false } = {}) {
    if (!this.plan) return false;
    const find = () => this.layout.nodes.find(hasPerson(id));
    if (!find()) {
      const path = this.pathTo(id);
      if (!path.length) return false;
      const openPath = () =>
        path.slice(1).forEach((child, i) => this.open.set(foldKey(this.ix, path[i], child), true));
      openPath();
      if (this.single) this.keepOneBranch(id);
      else if (this.hasTooManyCards()) {
        // Search must always work, so it collapses the rest.
        this.open.clear();
        openPath();
      }
      this.render();
    }
    const node = isNext ? nextPlace(this.layout.nodes, id, this.lastPlace) : find();
    if (!node) return false;
    this.lastPlace = node.key;
    this.view.center(node);
    return true;
  }

  minFit() {
    return this.focus ? MIN_FIT_FOCUSED : MIN_FIT;
  }

  fit(minScale = MIN_FIT) {
    if (!this.layout) return;
    const { nodes, bounds } = this.layout;
    this.view.fit(bounds, nodes.find(hasPerson(this.focus || this.home)) || nodes[0], minScale);
  }

  refit() {
    if (this.view.fitted) this.fit(this.minFit());
  }

  zoom(factor) {
    this.view.zoom(factor);
  }

  visibleIds() {
    return this.layout.nodes.flatMap((node) => node.rows.map((row) => row.id));
  }
}
