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
const { connectVisits, visit } = await import('../js/app/visits.js');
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
    ...{ mode: 'tree', focus: null, scope: null, open: new Map(), range: {}, group: [] },
    selected: null,
    select: (id) => (tree.selected = id),
    setGroup() {},
    arrange() {},
    render() {},
    hasTooManyCards: () => false,
  };
  const app = {
    tree,
    panel: { hidden: true, scrollTop: 0 },
    store: { visibleIds: ['f'] },
    isEditing: false,
    left: 0,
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
  app.isEditing = true;
  await visit(app, () => app.select('a'));
  assert.equal(entries.length, 3, 'editing leaves no visits');
  app.isEditing = false;
  app.select('b');

  history.go(-1);
  await settle();
  assert.deepEqual([app.tree.selected, app.panel.scrollTop, at], ['a', 30, 1]);
  history.go(1);
  await settle();
  assert.deepEqual([app.tree.selected, at], ['b', 2]);

  app.isEditing = true;
  history.go(-1);
  await settle();
  assert.deepEqual([app.left, app.tree.selected, at], [1, 'a', 1], 'editing ends first');

  app.store.visibleIds = ['g'];
  history.go(-1);
  await settle();
  assert.equal(app.tree.selected, 'a', 'a place of other files is not shown');
});
