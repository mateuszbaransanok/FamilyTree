// People named after who they are to `me`, for checking captions.
import { buildIndex } from '../../js/family/family-index.js';

const SEX = {
  grandfather: 'M',
  grandmother: 'F',
  father: 'M',
  mother: 'F',
  uncle: 'M',
  aunt: 'F',
  cousin: 'F',
  me: 'M',
  brother: 'M',
  brothersWife: 'F',
  brothersFatherInLaw: 'M',
  niece: 'F',
  wife: 'F',
  fatherInLaw: 'M',
  wifesSister: 'F',
  exWife: 'F',
  daughter: 'F',
  sonInLaw: 'M',
  grandson: 'M',
  grandsonsWife: 'F',
  cousinsPartner: 'F',
  halfSister: 'F',
  fathersPartner: 'F',
  greatGrandson: 'M',
  wifesGrandfather: 'M',
  stranger: 'M',
};
const CHILDREN = {
  grandfather: ['father', 'uncle'],
  grandmother: ['father'],
  uncle: ['cousin'],
  father: ['me', 'brother', 'halfSister'],
  mother: ['me', 'brother'],
  fathersPartner: ['halfSister'],
  brothersFatherInLaw: ['brothersWife'],
  brother: ['niece'],
  brothersWife: ['niece'],
  wifesGrandfather: ['fatherInLaw'],
  fatherInLaw: ['wife', 'wifesSister'],
  me: ['daughter'],
  wife: ['daughter'],
  daughter: ['grandson'],
  sonInLaw: ['grandson'],
  grandson: ['greatGrandson'],
};
const COUPLES = [
  ['me', 'wife', 'marriage'],
  ['me', 'exWife', 'divorced'],
  ['brother', 'brothersWife', 'marriage'],
  ['uncle', 'aunt', 'marriage'],
  ['daughter', 'sonInLaw', 'marriage'],
  ['grandson', 'grandsonsWife', 'marriage'],
  ['cousin', 'cousinsPartner', 'partner'],
];

export const kinFamily = () =>
  buildIndex({
    people: Object.entries(SEX).map(([id, sex]) => ({ id, sex })),
    parentChild: Object.entries(CHILDREN).flatMap(([parent_id, children]) =>
      children.map((child_id) => ({ parent_id, child_id })),
    ),
    partnerships: COUPLES.map(([a_id, b_id, kind]) => ({ a_id, b_id, kind })),
  });
