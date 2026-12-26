import { buildIndex } from '../family/family-index.js';

/** A person's descendants, their partners, and those who would lose their connection to the rest without them. */
export function branchOf(tree, id) {
  const ix = buildIndex(tree);
  const descendants = ix.descendants(id);
  const branch = new Set([...descendants].flatMap((x) => [x, ...ix.partners(x)]));
  ix.ancestors(id).forEach((x) => branch.delete(x));
  ix.partners(id).forEach((x) => {
    if (!descendants.has(x)) branch.delete(x);
  });
  branch.delete(id);

  const reachable = (blocked) => {
    const seen = new Set([id]);
    for (const x of seen)
      for (const next of [...ix.parents(x), ...ix.partners(x), ...ix.children(x)])
        if (!blocked.has(next)) seen.add(next);
    return seen;
  };
  const stays = reachable(branch);
  reachable(new Set()).forEach((x) => {
    if (!stays.has(x)) branch.add(x);
  });
  return branch;
}
