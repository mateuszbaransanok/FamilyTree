import { fullName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { avatar } from '../ui/avatar.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const CHANGES = {
  new: { label: tr`new person, not saved yet`, icon: 'plus' },
  removed: { label: tr`will be removed when you save`, icon: 'trash' },
  edited: { label: tr`unsaved changes`, icon: 'edit' },
};

const changeMark = ({ label, icon: name }) => html`<i class="change-mark" title="${label}">${icon(name)}</i>`;

function hintOf({ isGhost, canMark }) {
  if (isGhost) return tr`Click: tree starting from this person`;
  return canMark
    ? tr`Click: person card. Double-click: select for the scope`
    : tr`Click: person card. Double-click: tree starting from this person`;
}

const tile = (p, { isPartner, isGhost, canMark, hasConflict, change }) =>
  html`<div class="tile${isPartner ? ' mate' : ''}${change === 'removed' ? ' removed' : ''}">
    <button
      class="who"
      data-person="${p.id}"
      aria-label="${fullName(p)}${hasConflict && tr`, conflicting data in files`}${change && `, ${CHANGES[change].label}`}"
      title="${hintOf({ isGhost, canMark })}"
    >
      ${avatar(p)}${
        hasConflict &&
        html`<i class="conflict-mark" title="The files have conflicting data">${icon('warn')}</i>`
      }${change && changeMark(CHANGES[change])}
    </button>
    <b>${p.first_name || fullName(p)}</b><span class="surname">${p.first_name && p.last_name}</span>
    <small>${lifespan(p)}</small><small class="caption"></small>
  </div>`;

function foldButton(ix, node, { key, open, hidden, mate, port }) {
  const label = open ? tr`Collapse children` : tr`Expand children, hidden people: ${hidden}`;
  const pair = node.folds.length > 1 && mate ? tr`, relationship: ${fullName(ix.byId.get(mate))}` : '';
  return html`<button
    class="fold"
    style="left:${node.cw / 2 + port}px"
    data-toggle="${key}"
    aria-expanded="${String(open)}"
    aria-label="${label}${pair}"
  >
    ${open ? '−' : `+${hidden}`}
  </button>`;
}

/** Without what depends on the selected and marked people: the tree adds that itself. `canMark`: on the timeline. */
export const treeCard = (ix, node, { marksOf, canMark }) =>
  html`${node.rows.map(({ id, mate }) => tile(ix.byId.get(id), { isPartner: mate, isGhost: node.ghost, canMark, ...marksOf(id) }))}
  ${node.folds.map((fold) => foldButton(ix, node, fold))}`;
