import { branchOf } from '../data/branch.js';
import { isKnown } from '../data/match.js';
import { byName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { fileNames } from '../person/conflicts.js';
import { dialog } from '../ui/dialog.js';
import { $, html } from '../ui/dom.js';
import { busy, showError, toast } from '../ui/feedback.js';
import { peopleCount, peopleOutside } from './file-row.js';
import { connectPool, peoplePool } from './people-pool.js';

/** Copies people from the other open files to this one, together with their relationships. */
export function copyDialog({ data, ix, store, access }, index, onDone) {
  const file = data.files[index];
  const blockedOf = (p) =>
    !isKnown(p) &&
    !access.accounts[p.id] &&
    tr`fill in the first name, surname and at least the year of birth, or the e-mail address. Without them the site cannot recognise this person in two files`;
  const el = dialog(
    html`<h2>Copy people to: ${file.name}</h2>
      <p class="muted">
        People stay unchanged in their current files. Their data is copied, along with relations to others who
        will also be in this file.
      </p>
      <form>
        <h3>Who to copy <span class="muted" data-count></span></h3>
        ${peoplePool(peopleOutside(data, index).sort(byName), {
          noteOf: (p) => fileNames(data, p.sources),
          blockedOf,
        })}
        <p class="err" role="alert" hidden></p>
        <div class="actions">
          <button type="button" class="btn" data-close>Cancel</button>
          <button class="btn primary">Copy</button>
        </div>
      </form>`,
    { className: 'wide' },
  );
  const form = $('form', el);
  const chosen = connectPool(form, {
    branchOf: (id) => new Set([id, ...ix.partners(id), ...branchOf(data, id)]),
    onChange: (count, all) => {
      $('[data-count]', el).textContent = tr`(${count} of ${all})`;
    },
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    const ids = chosen();
    showError(form, ids.length ? '' : tr`Tick at least one person.`);
    if (!ids.length) return;
    busy(event.submitter, async () => {
      try {
        await store.copyPeople(ids, file.id);
      } catch (error) {
        showError(form, error.message);
        return;
      }
      el.close();
      await onDone();
      toast(tr`Copied to “${file.name}”: ${peopleCount(ids.length)}.`);
    });
  };
}
