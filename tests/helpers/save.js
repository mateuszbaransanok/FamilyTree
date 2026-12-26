// One change saved right away, the way edit mode saves them all at once.
export async function save(s, id, card) {
  await s.load();
  const saved = s.edit(id, card, {});
  const renamed = await s.saveEdits();
  return renamed.get(saved) ?? saved;
}

export async function remove(s, id, files) {
  const data = await s.load();
  const out = files || [data.files[data.byId.get(id).home].id];
  return save(s, id, { onlyRemove: true, out });
}
