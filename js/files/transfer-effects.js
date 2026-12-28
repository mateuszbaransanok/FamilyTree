// What moving, copying or removing people would change in each file.
import { gains, planTransfer } from '../data/transfer.js';

/**
 * What happens in each file: `added` with `relatives` among them, `updated` and `related` as in `gains`, `removed`,
 * `lost`: how many of its relationships no file will have,
 * and `stay`: those who are there now and will be, with `kept` among them: ticked, but related to someone who does not move.
 */
export function effectsOf(data, ids, { from, to }, { keep, bring, lost }) {
  const isIn = (id, i) => data.byId.get(id).sources.includes(i);
  const joining = (list, i) => [...list].filter((id) => !isIn(id, i)).length;
  const inNewFile = (i) => {
    const relatives = joining(bring, i);
    return { added: joining(ids, i) + relatives, relatives, ...gains(data, ids, i) };
  };
  return data.files.map((file, i) => {
    const ticked = ids.filter((id) => isIn(id, i)).length;
    const removed = from.includes(i) ? ids.filter((id) => isIn(id, i) && !keep.get(i)?.has(id)).length : 0;
    return {
      file,
      ticked,
      added: 0,
      relatives: 0,
      updated: 0,
      related: 0,
      ...(to.includes(i) && inNewFile(i)),
      removed,
      stay: data.people.filter((p) => p.sources.includes(i)).length - removed,
      kept: from.includes(i) ? ticked - removed : 0,
      lost: lost.filter(({ files }) => files.includes(i)).length,
    };
  });
}

export const isChanged = ({ added, updated, related, removed }) => added + updated + related + removed > 0;

/**
 * The plan for a choice of files, with its effects. `wantsRelations(i)`: the choice for a file people are removed from.
 * `canKeep`: files where relations can be kept: not where all the ticked people would then stay, which would be copying.
 */
export function decide(data, ids, { from, to }, wantsRelations = () => true) {
  const { keep, tied } = planTransfer(data, ids, from, to);
  const isLeaving = (i) => (id) => data.byId.get(id).sources.includes(i) && !keep.get(i)?.has(id);
  const canKeep = from.filter((i) => ids.some(isLeaving(i)));
  const keeping = canKeep.filter(wantsRelations);
  const plan = planTransfer(data, ids, from, to, { keeping });
  return { from, to, tied, canKeep, keeping, plan, effects: effectsOf(data, ids, { from, to }, plan) };
}

/** For each file: would removing the ticked people from it, or adding them to it, change anything. */
export function sensibleActions(data, ids) {
  const isIn = (i) => (id) => data.byId.get(id).sources.includes(i);
  const isGaining = (i) => Object.values(gains(data, ids, i)).some((n) => n > 0);
  return data.files.map((_, i) => ({
    from: ids.some(isIn(i)),
    to: ids.length > 0 && (!ids.every(isIn(i)) || isGaining(i)),
  }));
}
