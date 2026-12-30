// In a large family the lines of the timeline take long, so the cards and a message show first, and the lines once found.
import { tr } from '../i18n/i18n.js';
import { showMessage } from '../ui/feedback.js';

const LATER_FROM = 120; // cards; with fewer, finding the lines takes a moment only

/** Fills `layout.links` at once when that is quick, otherwise later, and then calls `onFound`. `isShown`: the layout is still on screen. */
export function findLines(layout, isShown, onFound) {
  const { lines } = layout;
  if (!lines) return;
  const fill = () => {
    layout.links = lines();
    delete layout.lines; // the same layout may be drawn again
  };
  if (layout.nodes.length < LATER_FROM) {
    fill();
    return;
  }
  const hideMessage = showMessage(tr`Drawing the lines of the timeline…`, 'working');
  // After the next frame, so that the browser shows the cards and the message before the long count.
  requestAnimationFrame(() =>
    setTimeout(() => {
      try {
        if (!isShown()) return; // another chart is shown by now
        fill();
        onFound();
      } finally {
        hideMessage();
      }
    }),
  );
}
