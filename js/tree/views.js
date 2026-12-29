// The ways to draw the family, on the page and in a picture.
import { tr } from '../i18n/i18n.js';
import { illustration } from './illustration.js';
import { lineage } from './lineage.js';
import { timeline } from './timeline.js';

/** `layout`: where everyone is, `about`: shown below the name or after pointing at it. */
export const VIEWS = {
  tree: {
    icon: 'leaf',
    name: tr`Tree`,
    about: tr`Photos on the branches and roots of a real tree`,
    layout: illustration,
  },
  generations: {
    icon: 'treeView',
    name: tr`Generations`,
    about: tr`Generation above generation, couples together`,
    layout: lineage,
  },
  timeline: {
    icon: 'timeline',
    name: tr`Timeline`,
    about: tr`Everyone by year of birth`,
    layout: timeline,
  },
};
