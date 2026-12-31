// The cards opened one after another, for the arrow beside the cross: after adding a child it leads back to the parent.
// The trail begins anew once the card is closed. Someone removed in the meantime is passed over.
import { tr } from '../i18n/i18n.js';
import { html } from '../ui/dom.js';
import { iconButton } from '../ui/icon-button.js';

const MAX_CARDS = 50;

/** Where on the trail the previous card is, or -1. */
const previousAt = (app) =>
  app.trail.findLastIndex((id) => {
    const now = app.current(id);
    return now && now !== app.selected && now !== app.draft?.id;
  });

/** Before the card of `id` opens in place of the one open now. Going back takes the trail back too. */
export function followCard(app, id, { isBack = false } = {}) {
  const at = previousAt(app);
  if (isBack && at >= 0 && app.current(app.trail[at]) === id) app.trail = app.trail.slice(0, at);
  else if (app.selected && app.selected !== id && !app.panel.hidden)
    app.trail = [...app.trail, app.selected].slice(-MAX_CARDS);
}

/** A save may give people new IDs: old → new. */
export function renameCards(app, renamed) {
  const nowOf = (id) => renamed.get(id) ?? id;
  app.selected = nowOf(app.selected);
  app.trail = app.trail.map(nowOf);
}

/** The person is chosen before the open card is left, because a new one where nothing was entered goes away then. */
export function openPrevious(app) {
  const at = previousAt(app);
  if (at < 0) return;
  const id = app.trail[at];
  app.leaving(async () => {
    app.trail = app.trail.slice(0, at + 1);
    await app.goTo(id, { isBack: true });
  });
}

/** On a phone the card would cover the person, so it closes first, and what was changed in it stays. */
export function showInTree(app, id) {
  if (app.isWide) {
    app.tree.reveal(id);
    return;
  }
  app.leaving(() => {
    app.closePanel();
    app.tree.reveal(app.current(id)); // after linking they may have another ID
  });
}

/** The same top of the card when viewing and editing. On a phone it stays in place and the card can be pulled down by it. */
export const cardTop = (app) =>
  html`<div class="tools card-top">
    ${previousAt(app) >= 0 && iconButton('back', tr`Previous card`, html`data-previous`)}
    ${iconButton('close', tr`Close card`, html`data-close`)}
  </div>`;
