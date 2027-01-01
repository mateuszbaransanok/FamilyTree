const DRAG_FROM = 5;
const DOUBLE_CLICK = { time: 400, distance: 30, zoom: 1.8 };
const KEY_MOVES = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const KEY_ZOOMS = { '+': 1.2, '=': 1.2, '-': 1 / 1.2 };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Mouse, fingers, wheel and keyboard. `view` has the methods `move` and `zoom`, and may have `inFrame`, which draws several moves at once. `signal`: when to stop listening to the window, `keyStep`: how far an arrow moves, in pixels. */
export function followGestures(el, view, signal, { keyStep = 60 } = {}) {
  const pointers = new Map();
  const starts = new Map(); // where each finger touched
  const state = { wasDragged: false };
  const together = (change) => (view.inFrame ? view.inFrame(change) : change());
  const pointOf = (event) => {
    const { left, top } = el.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  };

  const letGo = () => {
    pointers.clear();
    starts.clear();
  };

  el.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    // The first finger on the screen. A phone that goes back by a swipe from the edge may not tell that the earlier ones have left.
    if (event.isPrimary) letGo();
    const start = pointOf(event);
    pointers.set(event.pointerId, start);
    starts.set(event.pointerId, start);
    if (pointers.size === 1) state.wasDragged = false;
  });
  const drag = (event) => {
    const before = pointers.get(event.pointerId);
    if (!before) return;
    const now = pointOf(event);
    // Also a second finger has to move first, because a short tap of it marks someone (js/tree/holding.js).
    if (!state.wasDragged && distance(now, starts.get(event.pointerId)) < DRAG_FROM) return;
    state.wasDragged = true;
    const isPinch = pointers.size === 2;
    if (isPinch) {
      const [, other] = [...pointers].find(([id]) => id !== event.pointerId);
      const factor = distance(now, other) / (distance(before, other) || 1);
      view.zoom(factor, { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }, false);
    }
    const share = isPinch ? 0.5 : 1;
    view.move((now.x - before.x) * share, (now.y - before.y) * share);
    pointers.set(event.pointerId, now);
  };
  // On the whole window, because a drag may leave the tree.
  addEventListener('pointermove', (event) => together(() => drag(event)), { signal });
  const release = (event) => {
    pointers.delete(event.pointerId);
    starts.delete(event.pointerId);
  };
  addEventListener('pointerup', release, { signal });
  addEventListener('pointercancel', release, { signal });
  addEventListener('popstate', letGo, { signal });
  // Two fingers zoom, so a phone should not go back when one of them is at the edge.
  el.addEventListener('touchstart', (event) => event.touches.length > 1 && event.preventDefault(), {
    passive: false,
  });

  el.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const delta = Math.max(-60, Math.min(60, event.deltaY));
      const factor = Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.004));
      together(() => view.zoom(factor, pointOf(event), false));
    },
    { passive: false },
  );
  // Counted here, because not every phone reports a double tap as `dblclick`.
  let last = null;
  el.addEventListener('click', (event) => {
    const isOnCard = event.target.closest('.card');
    const click = { ...pointOf(event), time: event.timeStamp };
    const isDouble =
      last && click.time - last.time < DOUBLE_CLICK.time && distance(click, last) < DOUBLE_CLICK.distance;
    if (isOnCard || state.wasDragged) last = null;
    else if (isDouble) {
      last = null;
      view.zoom(DOUBLE_CLICK.zoom, click);
    } else last = click;
  });
  el.addEventListener('keydown', (event) => {
    if (KEY_MOVES[event.key]) {
      event.preventDefault();
      const [right, down] = KEY_MOVES[event.key];
      view.move(right * keyStep, down * keyStep, true);
    }
    if (KEY_ZOOMS[event.key]) view.zoom(KEY_ZOOMS[event.key]);
  });
  return state;
}
