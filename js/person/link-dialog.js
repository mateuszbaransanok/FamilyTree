// Choosing the other entry of a person when nothing in the data points to it.
import { byName, fullName } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, focusWithMouse, html } from '../ui/dom.js';
import { spotsOf } from './conflicts.js';
import { connectPicker, personPicker } from './person-picker.js';

/** An ancestor, a descendant or a partner cannot be the same person. Just having a child together is fine. */
function linkCandidates({ data, ix }, p) {
  const partners = data.partnerships
    .filter((link) => [link.a_id, link.b_id].includes(p.id))
    .flatMap((link) => [link.a_id, link.b_id]);
  const excluded = new Set([p.id, ...ix.descendants(p.id), ...ix.ancestors(p.id), ...partners]);
  return data.people.filter((x) => !excluded.has(x.id)).sort(byName);
}

export function linkDialog(app, p, onPick) {
  const el = dialog(
    html`<h2>Link with another person</h2>
      <p class="muted">
        Who is the same person as <b>${fullName(p)}</b> (${spotsOf(app.data, p)})? You will then choose the
        data that both will have.
      </p>
      ${personPicker(tr`Find a person`)}`,
    { className: 'wide' },
  );
  const { input } = connectPicker($('.picker', el), {
    ix: app.ix,
    people: linkCandidates(app, p),
    extraOf: (x) => spotsOf(app.data, x),
    onPick: ({ id }) => {
      el.close();
      onPick(app.data.byId.get(id));
    },
  });
  focusWithMouse(input);
}
