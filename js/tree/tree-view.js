import { defaultRoot } from '../family/family-index.js';
import { captionsFor } from '../family/kin.js';
import { peopleIn, rangeWith } from '../person/scope.js';
import { $, $$, html, put } from '../ui/dom.js';
import { treeCard } from './card.js';
import { ALL } from './generations.js';
import { followHolding } from './holding.js';
import { keptLayout } from './kept-layout.js';
import { hasPerson, personX } from './layout.js';
import { MOST_ROOM, layoutOptions } from './look.js';
import { personAt, toggled, withWholeCards } from './marking.js';
import { findLines } from './later-lines.js';
import { layoutInShape } from './shape.js';
import { Viewport } from './viewport.js';
import { VIEWS } from './views.js';
import { woodLayer } from './wood.js';
import { drawYears } from './year-lines.js';

const RESHAPE_AFTER = 200; // milliseconds without a change of the window
const SAME_SHAPE = 0.02;
const CLEAR = 24; // pixels between a person and the card next to them

const isMarking = ({ ctrlKey, metaKey }) => ctrlKey || metaKey;

const isSameRange = (a, b) => a.from === b.from && a.to === b.to;
const isSameFilter = (a, b) =>
  String(a.chosen) === String(b.chosen) && a.scope === b.scope && isSameRange(a.range, b.range);

export class TreeView {
  constructor(el, { onPerson, onZoom, onRange, onGroup, marksOf }) {
    Object.assign(this, { el, onPerson, onRange, onGroup, marksOf, presentLayout: keptLayout(this) });
    this.showMode('tree'); // until someone chooses another one
    this.range = ALL; // the generations shown
    this.group = []; // the marked people, whom the scope is about. Someone selected only has their card open
    this.scope = null; // which relatives of the group are shown, null: everyone
    this.cards = new Map();
    this.paths = [];
    this.pointed = null; // the key of the card under the mouse, or with the focus of the keyboard
    this.markups = new WeakMap();
    put(
      el,
      html`<div class="year-lines" aria-hidden="true"></div>
        <div class="world">
          <canvas class="wood" aria-hidden="true" hidden></canvas>
          <svg class="links"></svg>
          <div class="nodes"></div>
        </div>
        <div class="year-labels" aria-hidden="true"></div>`,
    );
    this.links = $('.links', el);
    this.box = $('.nodes', el);
    this.drawWood = woodLayer($('.wood', el));
    this.view = new Viewport(el, $('.world', el), {
      onChange: (view) => {
        onZoom(view.scale);
        drawYears(el, this.layout?.years, view);
      },
      boundsOf: () => this.layout?.bounds,
    });
    this.wasHeld = followHolding(el, {
      isMoved: () => this.view.wasDragged,
      onHold: (target) => this.hold(personAt(target)),
      onTap: (target) => this.hold(personAt(target)),
    });
    // Only the window: the card covers the tree without changing its size.
    new ResizeObserver(() => el.isConnected && this.refit()).observe(el, { box: 'border-box' });
    this.followPointing();
    el.addEventListener('click', (event) => this.click(event));
    el.addEventListener('keydown', (event) => this.pressKey(event));
  }

  /** A view that is gone, but still remembered by the browser, is replaced by the tree. */
  showMode(mode) {
    this.mode = Object.hasOwn(VIEWS, mode) ? mode : 'tree';
    this.el.classList.toggle('timeline', this.mode === 'timeline');
    this.el.classList.toggle('illustration', this.mode === 'tree');
  }

  // ---- Data and selection ----
  /** The places are counted from the founder, so that everyone in the family sees the same tree. */
  setData(ix) {
    Object.assign(this, { ix, founder: defaultRoot(ix) });
    this.captions = captionsFor(ix, this.selected);
  }

  /** The selected person stays in the same place on screen, unless the whole tree fits itself to the window. */
  update(ix, { selected }) {
    const place = () => this.layout?.nodes.find(hasPerson(selected));
    const before = place();
    this.selected = selected;
    this.setGroup(this.group.filter((id) => ix.byId.has(id)));
    this.setData(ix);
    if (!this.layout) return;
    const { fitted, scale } = this.view;
    this.render();
    const after = before && place();
    if (fitted) this.fit();
    else if (after) this.view.move((before.x - after.x) * scale, (before.y - after.y) * scale);
  }

  /** The person whose card is open. The scope stays as it is. */
  select(id) {
    this.selected = id;
    this.captions = captionsFor(this.ix, id);
    this.drawSelection();
  }

  /** With nobody marked there is no one the scope could be about. */
  setGroup(ids) {
    this.group = ids;
    if (!ids.length) this.scope = null;
  }

  /** Whom the chart is about, see js/person/scope.js. */
  get filter() {
    return { chosen: this.group, scope: this.scope, range: this.range };
  }

  /** `isLater`: a window covers the tree, so it is drawn only by `showFilter`, once the window is closed. */
  setFilter({ chosen, scope, range }, { isLater = false } = {}) {
    this.drawnFilter ??= this.filter;
    this.range = rangeWith(this.ix, chosen, range);
    this.setGroup(chosen);
    this.scope = chosen.length ? scope : null;
    if (!isLater) this.showFilter();
  }

  /** Draws the filter when it is not the one on the screen. */
  showFilter() {
    const { drawnFilter: before, filter: now } = this;
    this.drawnFilter = null;
    if (!before || isSameFilter(before, now)) return;
    const isEveryone = !before.scope && !now.scope && isSameRange(before.range, now.range);
    if (isEveryone) this.drawSelection();
    else this.renderWhole();
  }

  /** Marks everyone on the card of a person, or removes the marks. */
  mark(id) {
    const card = this.layout.nodes.find(hasPerson(id));
    if (!card) return;
    this.changeGroup(
      toggled(
        this.group,
        card.rows.map((row) => row.id),
      ),
      id,
    );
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
    this.render({ anchor });
    if (fitted) this.fit();
  }

  /** Marks everyone who joined a marked card. With a scope they change whom it shows, so true: the layout is new. */
  markWholeCards() {
    const whole = withWholeCards(this.group, this.layout?.nodes ?? []);
    if (whole === this.group) return false;
    this.setGroup(whole);
    if (!this.scope) return false;
    this.range = rangeWith(this.ix, this.group, this.range);
    this.layout = this.presentLayout();
    return true;
  }

  /** The avatar of the selected person, who the others are to them, and the marks. */
  drawSelection() {
    if (!this.isRendering && this.markWholeCards()) {
      this.render();
      return;
    }
    this.onGroup(this.group.length);
    for (const tile of $$('.tile', this.box)) {
      const face = $('.who', tile);
      const caption = $('.caption', tile);
      const { person } = face.dataset;
      face.classList.toggle('sel', person === this.selected);
      face.setAttribute('aria-pressed', this.group.includes(person));
      const text = this.captions.get(person) || '';
      if (caption.textContent !== text) caption.textContent = caption.title = text;
    }
    for (const { key, rows } of this.layout?.nodes ?? [])
      this.cards.get(key).classList.toggle(
        'marked',
        rows.some(({ id }) => this.group.includes(id)),
      );
    this.drawTies();
  }

  /** A finger does not point: a tap opens the card of the person at once. */
  followPointing() {
    const point = (target) => {
      const key = target?.closest('.card')?.dataset.key ?? null;
      if (key === this.pointed) return;
      this.pointed = key;
      this.drawTies();
    };
    this.el.addEventListener(
      'pointerover',
      ({ target, pointerType }) => pointerType !== 'touch' && point(target),
    );
    this.el.addEventListener('pointerleave', () => point(null));
    this.el.addEventListener('focusin', ({ target }) => target.matches(':focus-visible') && point(target));
    this.el.addEventListener('focusout', () => point(null));
  }

  /** Highlighted lines from the card pointed at to the parents, partners and children, and edges around their cards. */
  drawTies() {
    const { nodes = [], links = [] } = this.layout ?? {};
    const ids = nodes.find(({ key }) => key === this.pointed)?.rows.map(({ id }) => id) ?? [];
    const isTied = ({ people }) => !!people?.some((id) => ids.includes(id));
    const near = new Set([...ids, ...links.filter(isTied).flatMap(({ people }) => people)]);
    for (const { key, rows } of nodes)
      this.cards.get(key)?.classList.toggle(
        'near',
        rows.some(({ id }) => near.has(id)),
      );
    // On the timeline the line of a child starts from the one between the parents, so that one shines too.
    const nets = new Set(
      links.filter((link) => link.net !== undefined && isTied(link)).map(({ net }) => net),
    );
    const isBetweenParents = ({ look, net }) => ['mate', 'knot'].includes(look) && nets.has(net);
    this.paths.forEach((path, i) => {
      path.classList.toggle('lit', !!links[i] && (isTied(links[i]) || isBetweenParents(links[i])));
    });
    this.links.append(...this.paths, ...this.paths.filter((path) => path.classList.contains('lit'))); // on top
  }

  /** `mode`: tree, generations or timeline. The selected person, the filter and the generations stay. */
  setMode(mode) {
    this.showMode(mode);
    this.renderWhole({ isSmooth: false }); // the views melt into one another in place, js/ui/crossfade.js
  }

  /** All the generations, fitted to the window. */
  showAll() {
    this.range = ALL;
    this.renderWhole();
  }

  renderWhole(options) {
    this.render();
    this.fit(options);
  }

  // ---- Drawing ----
  /** The people shown now, also in another view, in the proportions of the screen. `size`: of the cards, `stretch`: how much room there is instead, see js/tree/shape.js. */
  layoutWith({ mode = this.mode, size = 1, stretch, isSketch = false, isLinesLater = false } = {}) {
    const only = peopleIn(this.ix, this.filter);
    const draw = (more, isRough) =>
      VIEWS[mode].layout(this.ix, this.founder, {
        only,
        ...layoutOptions(size, mode, more),
        isSketch: isRough || isSketch,
        isLinesLater,
      });
    if (stretch) return draw(stretch, isSketch);
    this.screen ??= this.view.ratio;
    return layoutInShape(draw, ({ bounds }) => bounds, this.screen, MOST_ROOM.chart);
  }

  /** `anchor`: a person who stays in the same place on screen. */
  render({ anchor } = {}) {
    if (!this.ix) return;
    const placeOf = () => {
      const node = anchor && this.layout?.nodes.find(hasPerson(anchor));
      return node && { x: personX(node, anchor), y: node.y };
    };
    const before = placeOf();
    this.range = rangeWith(this.ix, this.group, this.range);
    this.layout = this.presentLayout();
    while (this.markWholeCards()); // each of them may bring their own partners. The list only grows, so it ends
    this.isRendering = true; // the marks are whole already, and the cards below are of this layout
    const { layout } = this;
    findLines(
      layout,
      () => this.layout === layout,
      () => {
        this.drawLinks();
        this.drawTies();
      },
    );
    this.drawLinks();
    this.drawWood(this.layout);
    this.drawCards();
    this.isRendering = false;
    this.onRange();
    const after = before && placeOf();
    if (after) {
      const { scale } = this.view;
      this.view.move((before.x - after.x) * scale, (before.y - after.y) * scale, true);
    } else this.view.apply(false);
  }

  drawLinks() {
    put(
      this.links,
      this.layout.links.map(({ d, look }) => html`<path d="${d}" class="${look}" />`),
    );
    this.paths = $$('path', this.links);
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
      el.className = 'card';
      el.style.transform = `translate(${node.x - node.cw / 2}px,${node.y}px)`;
      const markup = String(treeCard(this.ix, node, this.marksOf));
      if (this.markups.get(el) === markup) continue;
      this.markups.set(el, markup);
      el.innerHTML = markup;
    }
    this.drawSelection();
  }

  // ---- Clicks ----
  /** A click opens the card of a person, and with Ctrl or Cmd it marks them. The same click again takes that back. */
  click(event) {
    const isKeyboard = event.detail === 0;
    if ((this.view.wasDragged || this.wasHeld()) && !isKeyboard) return;
    const person = personAt(event.target);
    if (!person) return;
    if (isMarking(event)) this.mark(person);
    else if (event.detail < 2) this.onPerson(person); // a double click must not open the card and close it at once
  }

  /** Not every browser turns Enter with Ctrl or Cmd into a click. */
  pressKey(event) {
    const person = event.key === 'Enter' && isMarking(event) && personAt(event.target);
    if (!person) return;
    event.preventDefault();
    if (!event.repeat) this.mark(person);
  }

  hold(person) {
    if (!person) return;
    navigator.vibrate?.(10); // the finger covers the card, so the phone tells that it is marked
    this.mark(person);
  }

  // ---- Whom to show ----
  /** Which relatives of the marked people to show, null: everyone. */
  setScope(scope) {
    this.setFilter({ ...this.filter, scope });
  }

  // ---- Searching and fitting ----
  /** Moves the tree to the left, without zooming, when the avatar of a person reaches beyond `right`, e.g. under the card. */
  keepClearOf(id, right) {
    const avatar = $(`[data-person="${CSS.escape(id)}"]`, this.box);
    const beyond = avatar && avatar.getBoundingClientRect().right + CLEAR - right;
    if (beyond > 0) this.view.move(-beyond, 0, true);
  }

  /** Moves to a person. Returns false when there is no such person. */
  reveal(id) {
    if (!this.ix?.byId.has(id)) return false;
    const find = () => this.layout.nodes.find(hasPerson(id));
    if (!find()) {
      this.range = ALL;
      this.scope = null; // someone the filter leaves out is found by going back to everyone
      this.render();
    }
    const node = find();
    this.view.center({ ...node, x: personX(node, id) });
    return true;
  }

  /** The whole chart in the middle of the screen, however small, and drawn again when the screen has another shape than before. */
  fit(options) {
    if (!this.layout) return;
    const { ratio } = this.view;
    if (Math.abs(Math.log(ratio / this.screen)) > SAME_SHAPE) {
      this.screen = ratio;
      this.render();
    }
    this.view.fit(this.layout.bounds, options);
  }

  /** The window changes many times in a row, so the chart follows it at once, and gets its new shape at the end. */
  refit() {
    clearTimeout(this.reshaping);
    if (!this.layout || !this.view.fitted) return;
    this.view.fit(this.layout.bounds);
    this.reshaping = setTimeout(() => this.view.fitted && this.fit(), RESHAPE_AFTER);
  }

  zoom(factor) {
    this.view.zoom(factor);
  }

  visibleIds() {
    return this.layout.nodes.flatMap((node) => node.rows.map((row) => row.id));
  }
}
