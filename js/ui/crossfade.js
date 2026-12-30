/** The person asked the system for less movement. */
export const isStill = matchMedia('(prefers-reduced-motion: reduce)');

/** Runs a `change` of what is on the screen, and the old look melts into the new one. Without the effect where the browser does not have it, or the person wants no animations. */
export function crossfade(change) {
  if (!document.startViewTransition || isStill.matches) return change();
  const { ready, updateCallbackDone } = document.startViewTransition(change);
  ready.catch(() => {}); // a hidden page, or the next change came sooner: only the effect is left out
  return updateCallbackDone;
}
