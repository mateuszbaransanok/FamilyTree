// The cards of the view by generations: partners stand together, everyone exactly once, and each card has its generation.
import { defaultRoot } from '../family/family-index.js';
import { generations } from './generations.js';
import { couplesOf } from './timeline-families.js';
import { birthYears } from './timeline-years.js';

/** The couples of a card, those who raise a child together first, because its line comes out from between them. */
function couplesToSeat(ix, ids) {
  const raiseChild = ([a, b]) => ix.children(a).some((kid) => ix.together(a, b, kid));
  const seen = new Set();
  const couples = [...ids].flatMap((a) => {
    seen.add(a);
    return ix
      .partners(a)
      .filter((b) => !seen.has(b))
      .map((b) => [a, b]);
  });
  return [...couples.filter(raiseChild), ...couples.filter((couple) => !raiseChild(couple))];
}

/** Partners in one line, as many couples as possible next to each other. A man has his partner on the right. */
function inLine(ix, ids) {
  const chainOf = new Map([...ids].map((id) => [id, [id]]));
  for (const [a, b] of couplesToSeat(ix, ids)) {
    const [one, other] = [chainOf.get(a), chainOf.get(b)];
    const hasRoom = (chain, id) => chain[0] === id || chain.at(-1) === id;
    if (one === other || !hasRoom(one, a) || !hasRoom(other, b)) continue;
    const left = one.at(-1) === a ? one : [...one].reverse();
    const right = other[0] === b ? other : [...other].reverse();
    const joined = [...left, ...right];
    joined.forEach((id) => chainOf.set(id, joined));
  }
  const sexRank = (id) => ({ M: 0, F: 1 })[ix.byId.get(id).sex] ?? 2;
  const [center] = [...ids].sort(
    (a, b) => ix.partners(b).length - ix.partners(a).length || sexRank(a) - sexRank(b),
  );
  const isOnRight = ix.byId.get(center).sex !== 'F'; // the first partner of the one with the most of them
  const main = chainOf.get(center);
  const first = ix.partners(center).find((id) => Math.abs(main.indexOf(id) - main.indexOf(center)) === 1);
  const isTurned = first && main.indexOf(first) > main.indexOf(center) !== isOnRight;
  const line = isTurned ? [...main].reverse() : [...main];
  const others = [...new Set(chainOf.values())].filter((chain) => chain !== main);
  others.forEach((chain, i) => {
    if ((i % 2 === 0) === isOnRight) line.push(...chain);
    else line.unshift(...chain);
  });
  return line;
}

/** Current partners come first, then those with children. */
function couplesInOrder(ix) {
  const isFormer = ([a, b]) => ['divorced', 'separated', 'widowed'].includes(ix.kind(a, b));
  const hasKids = ([a, b]) => ix.children(a).some((kid) => ix.parents(kid).includes(b));
  return couplesOf(ix)
    .map(({ ids }) => ids)
    .sort((a, b) => isFormer(a) - isFormer(b) || hasKids(b) - hasKids(a));
}

/**
 * Person → everyone on their card. Partners stay apart when a common card would have to be both above and below another one,
 * for example when someone was with a father and then with his son.
 */
export function cardsOf(ix) {
  const cardOf = new Map([...ix.byId.keys()].map((id) => [id, new Set([id])]));
  const leadsTo = (from, to) => {
    const reached = new Set([from]);
    for (const card of reached)
      for (const id of card)
        for (const kid of ix.children(id)) {
          if (cardOf.get(kid) === to && card !== to) return true;
          reached.add(cardOf.get(kid));
        }
    return false;
  };
  for (const [a, b] of couplesInOrder(ix)) {
    const [one, other] = [cardOf.get(a), cardOf.get(b)];
    if (one === other || leadsTo(one, other) || leadsTo(other, one)) continue;
    for (const id of other) {
      one.add(id);
      cardOf.set(id, one);
    }
  }
  return cardOf;
}

/** Lists of the people of `ix` who share a card, in the order in which they stand. */
export function groupsOf(ix, cardOf) {
  const partners = (id) => ix.partners(id).filter((partner) => cardOf.get(partner) === cardOf.get(id));
  const taken = new Set();
  return [...ix.byId.keys()].flatMap((start) => {
    if (taken.has(start)) return [];
    const ids = new Set([start]);
    for (const id of ids) partners(id).forEach((partner) => ids.add(partner));
    ids.forEach((id) => taken.add(id));
    return [inLine({ ...ix, partners }, ids)];
  });
}

/** From parents to children, without the ties that would make someone their own ancestor. */
function withoutLoops(cards, childrenOf) {
  const kids = new Map();
  const state = new Map();
  const visit = (card) => {
    state.set(card, 'open');
    const next = childrenOf(card).filter((kid) => {
      if (!state.has(kid)) visit(kid);
      return state.get(kid) !== 'open';
    });
    kids.set(card, next);
    state.set(card, 'done');
  };
  cards.forEach((card) => state.has(card) || visit(card));
  return kids;
}

/** Person → generation, the higher the younger. The same for partners on one card, and always higher than of all the parents. */
export function levelsOf(ix, together, years, home) {
  const cards = groupsOf(ix, together);
  const cardOf = new Map(cards.flatMap((ids) => ids.map((id) => [id, ids])));
  const around = (next) => (ids) =>
    [...new Set(ids.flatMap(next).map((id) => cardOf.get(id)))].filter((card) => card !== ids);
  const [parents, children] = [around(ix.parents), around(ix.children)];
  const levels = generations(
    { byId: new Map(cards.map((card) => [card, card])), parents, children, partners: () => [] },
    new Map(cards.map((ids) => [ids, ids.reduce((sum, id) => sum + years.get(id), 0) / ids.length])),
    cardOf.get(home),
  );

  const kids = withoutLoops(cards, children);
  const waiting = [...cards];
  for (const card of waiting)
    for (const kid of kids.get(card)) {
      if (levels.get(kid) > levels.get(card)) continue;
      levels.set(kid, levels.get(card) + 1);
      waiting.push(kid);
    }
  // Ancestors come up to their children when nothing holds them lower, so that the lines are short.
  for (const card of [...cards].sort((a, b) => levels.get(b) - levels.get(a))) {
    const above = kids.get(card);
    if (!above.length || above.length < parents(card).length) continue;
    levels.set(card, Math.min(...above.map((kid) => levels.get(kid))) - 1);
  }
  return new Map(cards.flatMap((ids) => ids.map((id) => [id, levels.get(ids)])));
}

const found = new WeakMap(); // family index → the result of generationsOf()

/** Person → generation, as in the rows of the charts. Always of the whole family, so that a number means the same in every view and window. */
export function generationsOf(ix) {
  if (!found.has(ix)) found.set(ix, levelsOf(ix, cardsOf(ix), birthYears(ix), defaultRoot(ix)));
  return found.get(ix);
}
