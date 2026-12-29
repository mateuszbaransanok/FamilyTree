// While someone types in a field, the tree waits: it would be laid out again after every letter.
const TEXT_FIELD = 'textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"])';

export const isTyping = ({ typedIn }) => !!typedIn?.isConnected;

/** Runs `fn` after a click that may be just happening, because a tree that moves in the middle of it would take the click elsewhere. */
function afterClick(isPressed, fn) {
  const soon = () => setTimeout(fn);
  if (!isPressed) return soon();
  const ends = new AbortController();
  for (const type of ['pointerup', 'pointercancel'])
    document.addEventListener(type, () => (ends.abort(), soon()), { capture: true, signal: ends.signal });
}

/** `onEnd` runs once a field where something was typed is left. */
export function followTyping(el, app, onEnd) {
  let isPressed = false;
  document.addEventListener('pointerdown', () => (isPressed = true), true);
  for (const type of ['pointerup', 'pointercancel'])
    document.addEventListener(type, () => (isPressed = false), true);
  el.addEventListener(
    'input',
    ({ target }) => {
      if (target.matches(TEXT_FIELD)) app.typedIn = target;
    },
    true,
  );
  el.addEventListener('focusout', ({ target }) => {
    if (target !== app.typedIn) return;
    afterClick(isPressed, () => {
      if (target !== app.typedIn || document.activeElement === target) return;
      app.typedIn = null;
      onEnd();
    });
  });
}
