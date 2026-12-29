// The trembling of a drawn tree where the mouse passes. It soon settles.
const REACH = 150; // pixels of the screen, like the other ones here
const MAX_SHIFT = 3;
const CALMING = 0.94;
const FULL_SPEED = 14;

const isStill = matchMedia('(prefers-reduced-motion: reduce)');
const smoothStep = (x) => x * x * (3 - 2 * x);

/** `draw(moving)` is called for each frame with the dots that move in it, and only while something does. */
export function trembling(draw) {
  let dots = [];
  let frame = 0;
  let mouse = null;

  const shake = (time) => {
    const moving = dots.filter((dot) => dot.shake);
    for (const dot of moving) {
      dot.shake = dot.shake * CALMING < 0.02 ? 0 : dot.shake * CALMING;
      const shift = dot.most * dot.shake;
      dot.dx = Math.sin(time * dot.speed + dot.phase) * shift;
      dot.dy = Math.cos(time * dot.speed * 1.13 + dot.phase) * shift;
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
        index: i,
        x,
        y,
        dx: 0,
        dy: 0,
        shake: 0,
        most: 0,
        speed: 0.016 + (i % 7) * 0.0021,
        phase: i * 2.4,
      }));
      return dots;
    },

    /** After a move of the mouse. `placeOf(x, y)`: where that is among the dots, `scale`: of the tree on the screen, `easeOf(i)`: how easily a dot moves, up to 1. */
    follow({ pointerType, clientX, clientY, buttons }, { placeOf, scale = 1, easeOf = () => 1 }) {
      if (pointerType !== 'mouse' || isStill.matches) return;
      const speed = mouse ? Math.min(1, Math.hypot(clientX - mouse.x, clientY - mouse.y) / FULL_SPEED) : 0;
      mouse = { x: clientX, y: clientY };
      if (!speed || buttons) return;
      const { x, y } = placeOf(clientX, clientY);
      const reach = REACH / scale;
      dots.forEach((dot, i) => {
        const [across, down] = [Math.abs(dot.x - x), Math.abs(dot.y - y)];
        if (across >= reach || down >= reach) return;
        const closeness = 1 - Math.hypot(across, down) / reach;
        if (closeness <= 0) return;
        dot.shake = Math.max(dot.shake, smoothStep(closeness) * speed);
        dot.most = (MAX_SHIFT * easeOf(i)) / scale;
      });
      frame ||= requestAnimationFrame(shake);
    },
  };
}
