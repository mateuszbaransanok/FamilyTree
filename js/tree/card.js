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
const lockMark = html`<i class="change-mark locked" title="Cannot be edited">${icon('editOff')}</i>`;

const LEAVES = 6; // the sizes, tones and angles in css/tree.css

/** Which leaf stands for the person from afar: it looks random, but stays the same. */
export const leafOf = (id) =>
  [...id].reduce((sum, sign) => (sum * 31 + sign.charCodeAt(0)) % 9973, 7) % LEAVES;

/** `needsFix`: the files conflict, or a date cannot be right. `isLocked`: while editing, someone in no file that may be edited. */
const tile = (p, { needsFix, change, isLocked }) =>
  html`<div class="tile${change === 'removed' ? ' removed' : ''}">
    <button
      class="who"
      data-person="${p.id}"
      data-leaf="${leafOf(p.id)}"
      aria-label="${fullName(p)}${needsFix && tr`, data to correct`}${change && `, ${CHANGES[change].label}`}${isLocked && tr`, cannot be edited`}"
      title="Click: person card. Hold, or click with Ctrl or Cmd: select for the scope"
    >
      ${avatar(p)}${
        needsFix && html`<i class="conflict-mark" title="Data to correct: open the card">${icon('warn')}</i>`
      }${change ? changeMark(CHANGES[change]) : isLocked && lockMark}
    </button>
    <b>${p.first_name || fullName(p)}</b><span class="surname">${p.first_name && p.last_name}</span>
    <small>${lifespan(p)}</small><small class="caption"></small>
  </div>`;

/** Without what depends on the selected and marked people: the tree adds that itself. */
export const treeCard = (ix, node, marksOf) =>
  html`${node.rows.map(({ id }) => tile(ix.byId.get(id), marksOf(id)))}`;
