// The trunk of the illustrated tree, and where it turns into limbs. They start side by side inside it, the outer ones along its edges,
// so that its outline goes on into theirs without corners.
import { clamp, mix } from './bough.js';
import { FORK } from './illustration-places.js';

export const BELOW_CARD = 170;
const POINTS = 24;
const NECK = 0; // where the limbs of the only person or couple begin to part, behind their card
const WIDER_LOW = 0.7; // how much wider it is at the ground

/** One person or couple is on the trunk itself. More of them stand above it, each on a limb. */
const sizeOf = (isOne, half) =>
  isOne
    ? { width: clamp(190 + half * 0.07, 220, 380), ground: BELOW_CARD + clamp(half * 0.2, 170, 340) }
    : { width: clamp(80 + half * 0.1, 120, 700), ground: BELOW_CARD + clamp(half * 0.25, 200, 1200) };

/** How far below the people on the trunk the ground is. */
export const groundBelow = (isOne, half) => sizeOf(isOne, half).ground;

/** `neck`: the height at which the limbs begin to part, `isBare`: there are none, only finer branches. */
export function trunkOf({ isOne, half, ground, isBare }) {
  const { width } = sizeOf(isOne, half);
  const neck = isOne ? NECK : mix(ground, BELOW_CARD, 0.25);
  const narrow = isOne ? 0.6 : 0.78; // how much of its width is left at the top
  const top = isBare ? FORK : neck - width * narrow * 0.45;
  return { width, ground, neck, top, narrow, isBare };
}

const lowestOf = ({ ground, width }) => ground + width * 0.32;

/** The middle of the trunk and half of its width at this height, as if it did not divide. */
export function trunkAt(trunk, y) {
  const { width, top, narrow } = trunk;
  const t = clamp((lowestOf(trunk) - y) / (lowestOf(trunk) - top), 0, 1);
  return {
    x: Math.sin(t * 3.4) * width * 0.1 * (1 - t),
    half: (width / 2) * (1 + WIDER_LOW * (1 - t) ** 3.2) * mix(1, narrow, t),
  };
}

/** Above the neck it narrows to nothing between the limbs. Without them it is only a little narrower at the top. */
export function trunkLine(trunk) {
  const { neck, top, isBare } = trunk;
  return Array.from({ length: POINTS + 1 }, (_, i) => {
    const y = mix(lowestOf(trunk), top, i / POINTS);
    const over = clamp((neck - y) / (neck - top), 0, 1);
    const split = isBare ? 1 - 0.5 * over ** 2 : 1 - over ** 1.6;
    const wedge = 0.15 + 0.85 * Math.sin((Math.min(1, i / 5) * Math.PI) / 2); // it ends between the roots, without corners
    const { x, half } = trunkAt(trunk, y);
    return { x, y, half: half * split * wedge };
  });
}

/**
 * Limbs that grow out of the same wood, whose middle is at `x` and which is twice `half` wide. `limbs`: [key, { x: where it leads, weight }].
 * Returns key → { x, half }. The outer ones are along its edges, and together they take the same area, so side by side they overlap.
 */
export function sideBySide(limbs, { x: middle, half: room }) {
  const total = limbs.reduce((sum, [, { weight }]) => sum + weight, 0);
  let before = 0;
  return new Map(
    [...limbs]
      .sort(([, a], [, b]) => a.x - b.x)
      .map(([key, { weight }]) => {
        const half = room * Math.sqrt(weight / total);
        const place = limbs.length > 1 ? before / (total - weight) : 0.5; // 0 at the left edge, 1 at the right one
        before += weight;
        return [key, { x: middle + (room - half) * (2 * place - 1), half }];
      }),
  );
}

/** The beginnings of the limbs that leave the trunk: key → { places, half }, the way inside it up to the neck, and half of the width there. */
export function limbStarts(limbs, trunk) {
  const { neck, ground } = trunk;
  const at = trunkAt(trunk, neck);
  const low = Math.min(ground - 10, neck + at.half * 2.4);
  const slots = [...sideBySide(limbs, at)];
  return new Map(
    slots.map(([key, { x, half }]) => [
      key,
      {
        half,
        places: [
          { x: mix(at.x, x, 0.6), y: low },
          { x, y: neck },
        ],
      },
    ]),
  );
}
