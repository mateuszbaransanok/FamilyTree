// The cards of the view by generations: partners stand together, everyone exactly once, and each card has its generation.
import { generations } from './generations.js';
import { couplesOf } from './timeline-families.js';

/** Partners in one line. The one with the most of them is in the middle, and a man has his partner on the right. */
function inLine(ix, ids) {
  const sexRank = (id) => ({ M: 0, F: 1 })[ix.byId.get(id).sex] ?? 2;
  const [center] = [...ids].sort(
    (a, b) => ix.partners(b).length - ix.partners(a).length || sexRank(a) - sexRank(b),
  );
  const taken = new Set([center]);
  /** A partner with their other partners further out. */
  const arm = (id) => {
    if (taken.has(id)) return [];
    taken.add(id);
    return [id, ...ix.partners(id).flatMap(arm)];
  };
  const sides = [[], []];
  const first = ix.byId.get(center).sex === 'F' ? 0 : 1;
  ix.partners(center).forEach((id, i) => sides[(first + i) % 2].push(...arm(id)));
  return [...sides[0].reverse(), center, ...sides[1]];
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
