import test from 'node:test';
import assert from 'node:assert/strict';

// A browser with nothing but history and storage.
const memory = () => {
  const box = {};
  return {
    getItem: (k) => box[k] ?? null,
    setItem: (k, v) => (box[k] = v),
    removeItem: (k) => delete box[k],
  };
};
const entries = [{ state: null }];
let at = 0;
const listeners = new Set();
const emit = () =>
  [...listeners].forEach((l) => {
    if (l.once) listeners.delete(l);
    l.fn({ state: entries[at].state });
  });
Object.assign(globalThis, {
  localStorage: memory(),
  sessionStorage: memory(),
  document: { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
  addEventListener: (type, fn, { once = false } = {}) => type === 'popstate' && listeners.add({ fn, once }),
  history: {
    get state() {
      return entries[at].state;
    },
    replaceState: (state) => (entries[at] = { state }),
    pushState: (state) => {
      entries.splice(at + 1);
      entries.push({ state });
      at += 1;
    },
    go: (steps) =>
      setTimeout(() => {
        at += steps;
        emit();
      }),
  },
});
const { connectVisits, endEditVisits, leaveCard, startEditVisits, visit } =
  await import('../js/app/visits.js');
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

function fakeApp() {
  const node = { key: 'k', x: 0, y: 0 };
  const tree = {
    ix: {
      byId: new Map([
        ['a', {}],
        ['b', {}],
      ]),
    },
    layout: { nodes: [node] },
    view: { size: () => ({ w: 10, h: 10 }), x: 0, y: 0, scale: 1, place() {} },
    el: { classList: { toggle() {} } },
    ...{ mode: 'tree', scope: null, range: {}, group: [] },
    showMode(mode) {
      this.mode = mode;
    },
    selected: null,
    select: (id) => (tree.selected = id),
    setGroup(ids) {
      tree.group = ids;
    },
    fit() {},
    arrange() {},
    render() {},
  };
  const app = {
    tree,
    panel: { hidden: true, scrollTop: 0 },
    store: { visibleIds: ['f'] },
    isEditing: false,
    left: 0,
    removed: new Map(),
    canCommit: true,
    commit: async () => app.canCommit,
    startEdit: () => {
      app.isEditing = true;
      startEditVisits();
    },
    current: (id) => id,
    select: (id) => {
      tree.select(id);
      app.panel.hidden = false;
    },
    closePanel: () => {
      tree.select(null);
      app.panel.hidden = true;
    },
    drawViewControls() {},
    remember() {},
    leaveEdit: async () => {
      app.left += 1;
      app.isEditing = false;
      await endEditVisits(app);
      return true;
    },
  };
  return app;
}

test('going back shows the previous card and forward the next one, and editing is skipped', async () => {
  const app = fakeApp();
  connectVisits(app);
  await visit(app, () => visit(app, () => app.select('a')));
  app.panel.scrollTop = 30;
  await visit(app, () => {}); // nothing new on the screen
  assert.equal(entries.length, 2, 'changes made together are one visit, and no change is none');
  await visit(app, () => app.select('b'));

  app.startEdit();
  await visit(app, () => app.select('a'));
  history.go(-1);
  await settle();
  assert.deepEqual(
    [app.tree.selected, app.isEditing],
    ['b', true],
    'back works from card to card in editing',
  );
  app.canCommit = false;
  history.go(1);
  await settle();
  assert.deepEqual([app.tree.selected, at], ['b', 2], 'a card to correct stays open');
  app.canCommit = true;
  history.go(1);
  await settle();
  assert.equal(app.tree.selected, 'a');
  await visit(app, () => app.select('b'));
  await app.leaveEdit();
  assert.equal(at, 2, 'the visits made while editing are gone');
  history.go(1);
  await settle();
  assert.deepEqual([app.tree.selected, at], ['b', 2], 'going forward does not lead to them either');

  app.startEdit();
  await visit(app, () => app.select('a'));
  await app.leaveEdit();
  assert.deepEqual(
    [at, entries.length],
    [3, 4],
    'the card left open after editing is a visit after the one before',
  );
  history.go(-1);
  await settle();
  assert.equal(app.tree.selected, 'b');

  app.startEdit();
  const { commit } = app;
  app.commit = async () => {
    app.select('a'); // the person was removed, so another card opens
    app.commit = commit;
    return true;
  };
  app.panel.scrollTop = 7;
  await leaveCard(app, () => visit(app, () => app.select('a')));
  history.go(-1);
  await settle();
  assert.deepEqual(
    [app.tree.selected, app.panel.scrollTop],
    ['b', 7],
    'back leads to the card that was left',
  );
  await app.leaveEdit();
  app.left = 0;

  history.go(-1);
  await settle();
  assert.deepEqual([app.tree.selected, app.panel.scrollTop, at], ['a', 30, 1]);
  history.go(1);
  await settle();
  assert.deepEqual([app.tree.selected, at], ['b', 2]);

  app.startEdit();
  history.go(-1);
  await settle();
  assert.deepEqual([app.left, app.tree.selected, at], [1, 'a', 1], 'editing ends first');

  app.store.visibleIds = ['g'];
  history.go(-1);
  await settle();
  assert.equal(app.tree.selected, 'a', 'a place of other files is not shown');
});

test('the filter chosen on the map stays after going back to the tree', async () => {
  const app = fakeApp();
  const window = {
    dataset: { window: 'map' },
    stateOf: () => ({ place: 'last' }),
    close: () => (open = null),
  };
  let open = null;
  document.querySelector = (selector) => (selector.startsWith('dialog[open]') ? open : null);
  listeners.clear();
  connectVisits(app);
  app.tree.ix.byId.set('c', {});
  await visit(app, () => app.select('c'));
  await visit(app, () => (open = window));
  Object.assign(app.tree, { group: ['a'], scope: 'ancestors', range: { from: 2, to: 3 } }); // what the map does
  history.go(-1);
  await settle();
  assert.deepEqual([open, app.tree.group, app.tree.scope], [null, ['a'], 'ancestors']);
  assert.deepEqual(app.tree.range, { from: 2, to: 3 });
  document.querySelector = () => null;
});
