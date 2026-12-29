/** The same edges with room added on both sides, so that the shape is exact. */
export function padded({ x0, x1, y0, y1 }, ratio) {
  const [width, height] = [x1 - x0, y1 - y0];
  const across = Math.max(0, height * ratio - width) / 2;
  const down = Math.max(0, width / ratio - height) / 2;
  return { x0: x0 - across, x1: x1 + across, y0: y0 - down, y1: y1 + down };
}
