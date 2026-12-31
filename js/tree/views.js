// The ways to draw the family, on the page and in a picture.
import { tr } from '../i18n/i18n.js';
import { illustration } from './illustration.js';
import { lineage } from './lineage.js';
import { timeline } from './timeline.js';

/** `layout`: where everyone is, `about`: shown below the name or after pointing at it, `leastGap` and `leastRoom`: how close the largest cards stand side by side, and their rows, times the usual room, see look.js. `labelRoom`: how much of the screen the labels at the left edge take, with a space after them, see edge-labels.js. */
export const VIEWS = {
  tree: {
    icon: 'leaf',
    name: tr`Tree`,
    about: tr`Photos on the branches and roots of a real tree`,
    layout: illustration,
    leastGap: 14,
    leastRoom: 0.57,
  },
  generations: {
    icon: 'treeView',
    name: tr`Generations`,
    about: tr`Generation above generation, couples together`,
    layout: lineage,
    leastGap: 14,
    leastRoom: 0.9, // for the lines between the rows
    labelRoom: 45,
  },
  timeline: {
    icon: 'timeline',
    name: tr`Timeline`,
    about: tr`Everyone by year of birth`,
    layout: timeline,
    leastGap: 28, // for the lines between the cards
    leastRoom: 0.88,
    labelRoom: 71,
  },
};
