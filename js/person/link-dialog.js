import { byName, fullName, nameWithYears } from '../family/names.js';
import { matcher } from '../lib/text.js';
import { dialog } from '../ui/dialog.js';
import { $, focusWithMouse, html, onButtons, put } from '../ui/dom.js';
import { spotsOf } from './conflicts.js';
import { entryLine } from './entry.js';

const MAX_RESULTS = 60;

/** An ancestor, a descendant or a partner cannot be the same person. Just having a child together is fine. */
function linkCandidates({ data, ix }, p) {
  const partners = data.partnerships
    .filter((link) => [link.a_id, link.b_id].includes(p.id))
    .flatMap((link) => [link.a_id, link.b_id]);
  const excluded = new Set([p.id, ...ix.descendants(p.id), ...ix.ancestors(p.id), ...partners]);
  return data.people.filter((x) => !excluded.has(x.id)).sort(byName);
}

export function linkDialog(app, p, onPick) {
  const candidates = linkCandidates(app, p);
  const el = dialog(
    html`<h2>Link to another entry</h2>
      <p class="muted">
        Choose the entry that also describes this person: <b>${fullName(p)}</b> (${spotsOf(app.data, p)}). You
        will settle the differences next, while editing.
      </p>
      <label
        >Find a person<input type="search" autocomplete="off" placeholder="first name, surname or year"
      /></label>
      <ul class="rel twins"></ul>`,
    { className: 'wide' },
  );
  const input = $('input', el);
  const list = $('.twins', el);
  const draw = () => {
    const matches = matcher(input.value);
    const found = candidates.filter((x) => matches(`${nameWithYears(x)} ${x.maiden_name}`));
    const rows = found.slice(0, MAX_RESULTS).map(
      (x) =>
        html`<li>
          <button type="button" class="chip" data-id="${x.id}">${entryLine(app, x)}</button>
        </li>`,
    );
    put(list, rows.length ? rows : html`<li class="muted">No one like that in the tree.</li>`);
  };
  onButtons(list, {
    id: (id) => {
      el.close();
      onPick(app.data.byId.get(id));
    },
  });
  input.oninput = draw;
  draw();
  focusWithMouse(input);
}
