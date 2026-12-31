// A smooth move of the chart, drawn frame by frame. A CSS transition would make the browser put the chart and everything over it, also the
// bar at the top, on layers of their own for that moment. The one of a large chart does not fit in the memory, so cards vanish and the screen flickers.
const DURATION = 320;
const slowingDown = (part) => 1 - (1 - part) ** 3;
const isStill = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** `draw(place)`: draws the chart at { x, y, scale }. Returns a function that goes to a place, and at once when it is not `isSmooth`. */
export function glider(draw) {
  let shown = null; // the place on the screen now
  let frame = 0;
  const show = (place) => {
    shown = place;
    draw(place);
  };
  return (to, isSmooth) => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!isSmooth || !shown || isStill()) {
      show(to);
      return;
    }
    const from = shown;
    let start = null;
    const step = (now) => {
      start ??= now;
      const part = Math.min(1, (now - start) / DURATION);
      const between = (key) => from[key] + (to[key] - from[key]) * slowingDown(part);
      frame = part < 1 ? requestAnimationFrame(step) : 0;
      show(part < 1 ? { x: between('x'), y: between('y'), scale: between('scale') } : to);
    };
    frame = requestAnimationFrame(step);
  };
}
