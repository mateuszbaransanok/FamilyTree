// Trees in memory instead of Google Drive.
import { Store } from '../../js/data/store.js';
import { buildIndex } from '../../js/family/family-index.js';
import { sampleFiles } from './families.js';

class MemoryDrive {
  email = 'me@example.com';
  files = sampleFiles();

  /** `roles`: whom to let in. */
  file(id, roles) {
    const file = this.files[id];
    if (!roles.includes(file?.perms[this.email]))
      throw Object.assign(new Error('You have no access to this file.'), { missing: true });
    return file;
  }
  async read(id, onAbout = () => {}) {
    onAbout({ name: this.files[id]?.data.name });
    const { data, perms } = this.file(id, ['reader', 'writer', 'owner']);
    const canEdit = perms[this.email] !== 'reader';
    return structuredClone({ data, issues: [], canEdit, canShare: canEdit });
  }
  async write(id, data) {
    this.file(id, ['writer', 'owner']).data = structuredClone(data);
  }
  async create(data) {
    const id = crypto.randomUUID();
    this.files[id] = { data: structuredClone(data), perms: { [this.email]: 'owner' } };
    return id;
  }
  async closeSharing() {
    return true;
  }
}

/** Opens our tree. `role`: my access to the file of the Jawor family. */
export async function start(role = 'reader') {
  const drive = new MemoryDrive();
  drive.files.jawor.perms[drive.email] = role;
  const s = new Store(drive);
  await s.open('ours');
  return s;
}
export const load = async (s) => {
  const d = await s.load();
  return { d, ix: buildIndex(d) };
};
export const raw = async (s, id) => (await s.drive.read(id)).data;
