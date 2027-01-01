// The trunk of the illustrated tree, and where it turns into limbs above and into roots below. Both start side by side inside it,
// the outer ones along its edges, so that its outline goes on into theirs without corners.
import { mix } from './bough.js';
import { clamp } from '../lib/numbers.js';
import { FORK } from './illustration-places.js';
import { FACE, H } from './layout.js';

export const BELOW_CARD = H - FACE + 16; // from the photo
const POINTS = 24;
const NECK = 0; // where the limbs of the only person or couple begin to part, behind their card
const WIDER_LOW = 0.4; // how much wider it is at the ground
const HELD = 1.5; // how wide the trunk is at least under more people, for half of their row

/** One person or couple is on the trunk itself. More of them stand above it, each on a limb. */
const sizeOf = (isOne, half) =>
  isOne
    ? { width: clamp(190 + half * 0.07, 220, 380), ground: BELOW_CARD + clamp(half * 0.2, 170, 340) }
    : { width: clamp(80 + half * 0.1, 120, 700), ground: BELOW_CARD + clamp(half * 0.25, 200, 1200) };

/** How far below the people on the trunk the ground is. */
export const groundBelow = (isOne, half) => sizeOf(isOne, half).ground;

/** `neck`: the height at which the limbs begin to part, `isBare`: there are none, only finer branches. `held`: half of the row on it. */
export function trunkOf({ isOne, half, ground, isBare, held = 0 }) {
  const usual = sizeOf(isOne, half).width;
  const width = isOne ? usual : Math.max(usual, Math.min(held * HELD, 1000));
  const neck = isOne ? NECK : mix(ground, BELOW_CARD, 0.25);
  const narrow = isOne ? 0.6 : 0.88; // how much of its width is left at the top
  // Between limbs that part below the cards the wood ends low, as a fork, not as a peak sticking up between them.
  const top = isBare ? FORK : neck - width * narrow * (isOne ? 0.45 : 0.2);
  return { width, ground, neck, top, narrow, isBare, isOne };
}

/** A little below the ground, where the roots that leave it cover its end. */
const lowestOf = ({ ground }) => ground + 12;

/** The middle of the trunk and half of its width at this height, as if it did not divide. */
function trunkAt(trunk, y) {
  const { width, top, narrow, isOne } = trunk;
  const t = clamp((lowestOf(trunk) - y) / (lowestOf(trunk) - top), 0, 1);
  // A tall trunk bends a little. A short and wide one stays upright, as any bend would tilt its edges far, and so does the foot.
  const bend = isOne ? Math.sin(t * 3.4) * width * 0.1 * (1 - t) * Math.min(1, t / 0.3) ** 2 : 0;
  return {
    x: bend,
    half: (width / 2) * (1 + WIDER_LOW * (1 - t) ** 2.5) * mix(1, narrow, t),
  };
}

/** Above the neck it narrows to nothing between the limbs. Without them it is only a little narrower at the top. */
export function trunkLine(trunk) {
  const { neck, top, isBare } = trunk;
  return Array.from({ length: POINTS + 1 }, (_, i) => {
    const y = mix(lowestOf(trunk), top, i / POINTS);
    const over = clamp((neck - y) / (neck - top), 0, 1);
    const split = isBare ? 1 - 0.5 * over ** 2 : 1 - over ** 1.6;
    const wedge = 0.8 + 0.2 * Math.sin((Math.min(1, i / 2) * Math.PI) / 2); // its end is rounded, between the roots
    const { x, half } = trunkAt(trunk, y);
    return { x, y, half: half * split * wedge };
  });
}

/**
 * Limbs that grow out of the same wood, whose middle is at `x` and which is twice `half` wide. `limbs`: [key, { x: where it leads, weight }].
 * Returns key → { x, half }. The outer ones are along its edges, and together they take the same area, so side by side they overlap.
 * `isApart`: they share the width instead, so that the edges of the neighbours do not cross where they part.
 */
export function sideBySide(limbs, { x: middle, half: room }, isApart = false) {
  const total = limbs.reduce((sum, [, { weight }]) => sum + weight, 0);
  let before = 0;
  return new Map(
    [...limbs]
      .sort(([, a], [, b]) => a.x - b.x)
      .map(([key, { weight }]) => {
        const half = room * (isApart ? weight / total : Math.sqrt(weight / total));
        const place = limbs.length > 1 ? before / (total - weight) : 0.5; // 0 at the left edge, 1 at the right one
        before += weight;
        return [key, { x: middle + (room - half) * (2 * place - 1), half }];
      }),
  );
}

/**
 * Where the roots leave the trunk: key → { x, half } at the ground, side by side in the order of where they lead, together as wide
 * as the trunk there. `roots`: [key, { x: where it leads, weight }].
 */
export function rootStarts(roots, trunk) {
  const { x: middle, half: room } = trunkAt(trunk, trunk.ground);
  const total = roots.reduce((sum, [, { weight }]) => sum + weight, 0) || 1;
  let left = middle - room;
  return new Map(
    [...roots]
      .sort(([, a], [, b]) => a.x - b.x)
      .map(([key, { weight }]) => {
        const half = (room * weight) / total;
        left += half * 2;
        return [key, { x: left - half, half }];
      }),
  );
}

/**
 * The beginnings of the limbs that leave the trunk: key → { places, half }, the way inside it up to the neck, and half of the width there.
 * Behind the only card they may overlap, as the card hides where they part. Below more cards the parting shows, and overlapping limbs
 * would look like a twisted rope there.
 */
export function limbStarts(limbs, trunk) {
  const { neck, ground, isOne } = trunk;
  const at = trunkAt(trunk, neck);
  const low = Math.min(ground - 10, neck + at.half * 2.4);
  // By the area, as further up, or a limb with a small part of the family would be thinner than the branches on it.
  const sizes = isOne ? limbs : limbs.map(([key, { x, weight }]) => [key, { x, weight: Math.sqrt(weight) }]);
  const slots = [...sideBySide(sizes, at, !isOne)];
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
