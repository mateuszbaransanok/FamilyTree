import test from 'node:test';
import assert from 'node:assert/strict';
import { collectChanges } from '../js/person/changes.js';
import { createDraft, isChanged } from '../js/person/draft.js';
import { load } from './helpers/fake-files.js';
import { chain } from './helpers/google.js';
import { save } from './helpers/save.js';

const PIC = 'data:image/png;base64,AAAA';

test('a removed photo is a change to save, and it is gone after the save', async () => {
  const { s } = await chain();
  const { id } = (await load(s)).d.people[0];
  await save(s, id, { patch: { photo: PIC, grave_photo: PIC, deceased: true } });
  const { d, ix } = await load(s);
  const app = { store: s, data: d, ix, access: d.access };
  const draft = createDraft(app, d.byId.get(id));
  assert.ok(!isChanged(draft));

  draft.values.photo = draft.values.grave_photo = '';
  assert.ok(isChanged(draft));
  const { card, lines } = collectChanges(app, draft);
  assert.deepEqual(card.patch, { photo: '', grave_photo: '' });
  assert.deepEqual(
    lines.map(({ sign }) => sign),
    ['minus', 'minus'],
  );
  await save(s, id, card);
  const after = (await load(s)).d.byId.get(id);
  assert.deepEqual([after.photo, after.grave_photo], ['', '']);

  draft.newPhotos.photo = PIC; // another one instead
  assert.equal(collectChanges(app, draft).card.patch.photo, PIC);
});
