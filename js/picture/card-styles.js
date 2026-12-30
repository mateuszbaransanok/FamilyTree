// The background of the cards in the picture. On the page it is always white, solid and as large as the card.
import { tr } from '../i18n/i18n.js';

const NONE = 'none';

export const FILLS = {
  white: { name: tr`White`, about: tr`The same as in the chart` },
  green: { name: tr`Green`, about: tr`The colour of the branches, with a light edge` },
  orange: { name: tr`Orange`, about: tr`A pale background with an orange edge` },
  [NONE]: { name: tr`No background`, about: tr`Only the photos and the names` },
};
export const EFFECTS = {
  solid: { name: tr`Solid`, about: tr`Nothing can be seen through the cards` },
  blurred: { name: tr`Frosted`, about: tr`The branches and lines behind the cards are blurred` },
  clear: { name: tr`See-through`, about: tr`The branches and lines behind the cards can be seen` },
};
export const EXTENTS = {
  whole: { name: tr`Whole card`, about: tr`With the photos inside` },
  compact: { name: tr`Compact`, about: tr`From the middle of the photos to the end of the texts` },
};

export const USUAL_CARDS = { fill: 'white', effect: 'solid', extent: 'whole' };

const OPACITY = { solid: 1, blurred: 0.55, clear: 0.55 };

/** White cards on white paper need an edge. */
const COLORS = {
  white: { fill: 'card', edge: 'line', edgeWidth: 1 },
  green: { fill: 'green', edge: 'green-edge', edgeWidth: 3, isDark: true },
  orange: { fill: 'marked', edge: 'grave', edgeWidth: 3, isDark: true },
  [NONE]: { fill: null },
};

export const hasBackground = ({ fill }) => fill !== NONE;

/** `fill` and `edge`: colours from css/base.css, `fill` is null without a background, `isDark`: pale texts cannot be read on it. */
export function cardStyle({ fill, effect, extent }) {
  const hasFill = hasBackground({ fill });
  return {
    ...COLORS[fill],
    opacity: OPACITY[effect],
    isBlurred: hasFill && effect === 'blurred',
    isSeeThrough: hasFill && effect === 'clear',
    isCompact: !hasFill || extent === 'compact',
  };
}
