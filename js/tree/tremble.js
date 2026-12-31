// The leaves of a drawn tree that the mouse brushes on its way. They bend the way it goes, swing back and soon settle.
import { isStill } from '../ui/crossfade.js';

const REACH = 85; // how far from the way of the mouse, in pixels, like the other ones here
const MOST_BENT = 0.9; // how far a leaf turns, in radians
const CALMING = 0.96;
const FULL_SPEED = 6;
const PAUSE = 100; // milliseconds without the mouse, after which it may have come from anywhere

/** How far a dot is from the straight way between two places. */
export function distanceToWay({ x, y }, from, to) {
  const [across, down] = [to.x - from.x, to.y - from.y];
  const length = across ** 2 + down ** 2;
  const part = length ? ((x - from.x) * across + (y - from.y) * down) / length : 0;
  const nearest = Math.min(1, Math.max(0, part));
  return Math.hypot(x - from.x - across * nearest, y - from.y - down * nearest);
}

/** `draw(moving)` is called for each frame with the dots that move in it, and only while something does. */
export function trembling(draw) {
  let dots = [];
  let frame = 0;
  let mouse = null;

  const shake = (time) => {
    const moving = dots.filter((dot) => dot.shake);
    for (const dot of moving) {
      dot.since ??= time;
      dot.shake = dot.shake * CALMING < 0.02 ? 0 : dot.shake * CALMING;
      dot.bent = Math.sin((time - dot.since) * dot.speed) * MOST_BENT * dot.shake;
    }
    draw(moving);
    frame = moving.some((dot) => dot.shake) ? requestAnimationFrame(shake) : 0;
  };

  return {
    /** The points of another tree, as dots for drawTree(). */
    plant(places) {
      cancelAnimationFrame(frame);
      frame = 0;
      dots = places.map(({ x, y }, i) => ({
        x,
        y,
        bent: 0,
        shake: 0,
        way: null, // where the mouse went
        since: null,
        speed: 0.012 + (i % 7) * 0.0016,
      }));
      return dots;
    },

    /** After a move of the mouse. `placeOf(x, y)`: where that is among the dots, `size`: how much of their places there is in one pixel of the background. */
    follow({ pointerType, clientX, clientY, buttons, timeStamp }, { placeOf, size = 1 }) {
      if (pointerType !== 'mouse' || isStill.matches) return;
      const before = mouse;
      mouse = { x: clientX, y: clientY, timeStamp };
      if (!before || buttons || timeStamp - before.timeStamp > PAUSE) return;
      const [across, down] = [mouse.x - before.x, mouse.y - before.y];
      const length = Math.hypot(across, down);
      if (!length) return;
      const [from, to] = [placeOf(before.x, before.y), placeOf(mouse.x, mouse.y)];
      const speed = Math.min(1, length / FULL_SPEED);
      for (const dot of dots) {
        const closeness = 1 - distanceToWay(dot, from, to) / (REACH * size);
        if (closeness <= 0) continue;
        if (!dot.shake) Object.assign(dot, { way: { x: across / length, y: down / length }, since: null });
        dot.shake = Math.max(dot.shake, Math.min(1, closeness * 2) * speed); // all the same in the nearer half
      }
      frame ||= requestAnimationFrame(shake);
    },
  };
}
