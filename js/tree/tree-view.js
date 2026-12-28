import { relations } from '../family/kin.js';
import { tr } from '../i18n/i18n.js';
import { scopeOf } from '../person/scope.js';
import { $, $$, html, put } from '../ui/dom.js';
import { toast } from '../ui/feedback.js';
import { treeCard } from './card.js';
import { closedOf, lastOpen, nextClosed } from './folding.js';
import { ALL, narrower, wider } from './generations.js';
import { H, foldKey, layout, personX } from './layout.js';
import { MAX_CARDS, plan } from './plan.js';
import { hasPerson, nextPlace, pathTo } from './places.js';
import { markByHolding, markableAt, toggled } from './marking.js';
import { pressHandler } from './presses.js';
import { timeline } from './timeline.js';
import { EDGE, Viewport, shiftInto } from './viewport.js';
import { drawYears } from './year-lines.js';

const MIN_FIT = 0.2;
/** With a single person, names should be readable right away. */
const MIN_FIT_FOCUSED = 0.5;
const TOOLBAR = 84;
const EDIT_BAR = 76;

export class TreeView {
  constructor(el, { onPerson, onRoot, onZoom, onFolds, onGroup, isCovered, marksOf }) {
    Object.assign(this, { el, onFolds, onRoot, onGroup, marksOf });
    this.open = new Map();
    this.mode = 'timeline'; // until someone chooses the tree
    el.classList.add('timeline');
    this.range = ALL; // generations on the timeline
    this.group = []; // the people marked on the timeline, whom the scope is about. Someone selected only has their card open
    this.scope = null; // which relatives of the group the timeline shows, null: everyone
    this.cards = new Map();
    this.paths = [];
    this.markups = new WeakMap();
    put(
      el,
      html`<div class="year-lines" aria-hidden="true"></div>
        <div class="world">
          <svg class="links"></svg>
          <div class="nodes"></div>
        </div>
        <div class="year-labels" aria-hidden="true"></div>`,
    );
    this.links = $('.links', el);
    this.box = $('.nodes', el);
    this.view = new Viewport(el, $('.world', el), (view) => {
      onZoom(view.scale);
      drawYears(el, this.layout?.years, view);
    });
    this.presses = pressHandler({
      onSingle: (id) => this.ix.byId.has(id) && onPerson(id),
      onDouble: (id) => (id === this.focus || this.isTimeline ? onPerson(id) : onRoot(id)),
      isCovered,
    });
    this.holds = markByHolding(this);
    new ResizeObserver(() => el.isConnected && this.refit()).observe(el);
    el.addEventListener('click', (event) => this.click(event));
  }

  get isTimeline() {
    return this.mode === 'timeline';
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
    this.setGroup(this.group.filter((id) => ix.byId.has(id)));
    this.setData(ix, home);
    if (!this.layout) return;
    const { fitted, scale } = this.view;
    this.render();
    const after = before && place();
    if (fitted) this.refit();
    else if (after) this.view.move((before.x - after.x) * scale, (before.y - after.y) * scale);
  }

  /** The person whose card is open. The scope stays as it is. */
  select(id) {
    this.selected = id;
    this.captions = relations(this.ix, id);
    this.drawSelection();
  }

  /** With nobody marked there is no one the scope could be about. */
  setGroup(ids) {
    this.group = ids;
    if (!ids.length) this.scope = null;
  }

  /** Marks one more person on the timeline, or removes the mark. */
  mark(id) {
    this.presses.cancel();
    this.changeGroup(toggled(this.group, id), id);
  }

  /** `anchor`: who stays in the same place on screen. */
  changeGroup(ids, anchor = null) {
    const { fitted } = this.view;
    const hadScope = this.scope;
    this.setGroup(ids);
    if (!hadScope) {
      this.drawSelection();
      return;
    }
    this.range = ALL;
    this.render({ anchor: `t:${anchor}` });
    if (fitted) this.fit();
  }

  /** The ring of the selected person, who the others are to them, and the marks. */
  drawSelection() {
    if (this.isTimeline && this.layout?.levels) this.updateFolds();
    this.onGroup(this.group.length);
    this.el.classList.toggle('marking', this.group.length > 0);
    for (const tile of $$('.tile', this.box)) {
      const face = $('.who', tile);
      const caption = $('.caption', tile);
      const { person } = face.dataset;
      face.classList.toggle('sel', person === this.selected);
      const isMarked = this.group.includes(person);
      tile.parentElement.classList.toggle('marked', isMarked);
      $('.mark', tile.parentElement)?.setAttribute('aria-pressed', isMarked);
      const text = this.captions.get(person) || '';
      if (caption.textContent !== text) caption.textContent = caption.title = text;
    }
    const lit = [this.selected, ...this.group];
    this.paths.forEach((path, i) => {
      path.classList.toggle('lit', !!this.layout?.links[i]?.people?.some((id) => lit.includes(id)));
    });
    this.links.append(...this.paths, ...this.paths.filter((path) => path.classList.contains('lit'))); // on top
  }

  /** Settles the roots. Collapsing branches does not change them, so the trees do not jump. */
  arrange() {
    this.plan = plan(this.ix, this.focus, this.home);
  }

  /** `mode`: tree or timeline. The selected person stays selected. */
  setMode(mode) {
    this.setGroup([]);
    this.mode = mode;
    this.el.classList.toggle('timeline', this.isTimeline);
    this.setFocus(null);
  }

  /** The tree of one person, or without them everyone at once. The timeline always has everyone. */
  setFocus(id = null) {
    if (this.isTimeline && id) {
      this.reveal(id);
      return;
    }
    this.focus = id;
    this.open.clear();
    this.range = ALL;
    this.arrange();
    this.render();
    this.fit(this.minFit());
  }

  // ---- Drawing ----
  render({ anchor } = {}) {
    if (!this.plan) return;
    const byKey = (key) => key && this.layout?.nodes.find((node) => node.key === key);
    const before = byKey(anchor);
    this.layout = this.isTimeline
      ? timeline(this.ix, this.home, {
          range: this.range,
          only: this.scope && scopeOf(this.ix, this.group, this.scope),
        })
      : layout(this.ix, this.plan.roots, this.isOpen);
    put(
      this.links,
      this.layout.links.map(
        ({ d, ghost, look, length }) =>
          html`<path d="${d}" class="${ghost ? 'ghost' : look}" ${length && html`pathLength="${length}"`} />`,
      ),
    );
    this.paths = $$('path', this.links);
    this.drawCards();
    this.updateFolds();
    const after = before && byKey(anchor);
    if (after) {
      // The clicked card stays in the same place on screen.
      const { scale } = this.view;
      this.view.move((before.x - after.x) * scale, (before.y - after.y) * scale, true);
    } else this.view.apply(false);
  }

  /** The generations shown after hiding or bringing one back, counted from the marked people, or else from the selected one. Null when that is not possible. */
  nextRange(change) {
    const { generations, levels } = this.layout;
    const centers = (this.group.length ? this.group : [this.selected || this.home])
      .map((id) => generations.get(id))
      .filter((level) => level !== undefined);
    return change(levels, this.range, centers.length ? centers : [levels[0]]);
  }

  updateFolds() {
    this.onFolds({
      canFold: this.isTimeline ? !!this.nextRange(narrower) : lastOpen(this.layout).length > 0,
      canUnfold: this.isTimeline ? !!this.nextRange(wider) : nextClosed(this.layout).length > 0,
    });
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
      const markup = String(treeCard(this.ix, node, { marksOf: this.marksOf, canMark: this.isTimeline }));
      if (this.markups.get(el) === markup) continue;
      this.markups.set(el, markup);
      el.innerHTML = markup;
    }
    this.drawSelection();
  }

  // ---- Clicks ----
  click(event) {
    const isKeyboard = event.detail === 0;
    if ((this.view.wasDragged || this.holds.wasHeld) && !isKeyboard) return;
    const fold = event.target.closest('[data-toggle]');
    const face = event.target.closest('[data-person]');
    const isGhost = face?.closest('.ghost');
    const wantsMark = event.ctrlKey || event.metaKey || event.target.closest('[data-mark]');
    const marked = wantsMark && markableAt(event.target);
    if (marked) this.mark(marked);
    else if (face && !isGhost) this.presses.press(face.dataset.person);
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
    else if (!this.unfold([key])) return;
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
    if (this.isTimeline) this.range = this.nextRange(narrower);
    else lastOpen(this.layout).forEach((key) => this.open.set(key, false));
    this.render();
    this.fit();
  }

  unfoldNext() {
    if (this.isTimeline) this.range = this.nextRange(wider);
    // In a very large tree there may be room only for the selected person.
    else if (!this.unfold(nextClosed(this.layout)) && !this.unfold(closedOf(this.layout, [this.selected])))
      return;
    this.render();
    this.fit();
  }

  /** Which relatives of the marked people the timeline shows, null: everyone. With nobody marked, it marks the selected person, or the one from home. */
  setScope(scope) {
    this.scope = scope;
    if (scope && !this.group.length)
      this.setGroup([this.selected, this.home].filter((id) => this.ix.byId.has(id)).slice(0, 1));
    this.range = ALL;
    this.render();
    this.fit();
  }

  // ---- Searching and fitting ----
  /** Expands the path to a person. `isNext`: move on to another place they stand in. Returns false when they are not in the current view. */
  reveal(id, { isNext = false } = {}) {
    if (!this.plan) return false;
    const find = () => this.layout.nodes.find(hasPerson(id));
    if (!find() && this.isTimeline) {
      this.range = ALL;
      this.scope = null; // someone outside the scope is found by going back to everyone
      this.render();
    }
    if (!find()) {
      const path = pathTo(this.ix, this.plan.roots, id);
      if (!path.length) return false;
      const openPath = () =>
        path.slice(1).forEach((child, i) => this.open.set(foldKey(this.ix, path[i], child), true));
      openPath();
      if (this.hasTooManyCards()) {
        // Search must always work, so it collapses the rest.
        this.open.clear();
        openPath();
      }
      this.render();
    }
    const node = isNext ? nextPlace(this.layout.nodes, id, this.lastPlace) : find();
    if (!node) return false;
    this.lastPlace = node.key;
    this.view.center({ ...node, x: personX(node, id) });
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

  /** The whole chart on screen, however small. That small, it is not the usual size, so the window does not go back to it by itself. */
  fitAll() {
    this.fit(0);
    if (this.view.scale < this.minFit()) this.view.fitted = false;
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
