import { fullName, nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { avatar } from '../ui/avatar.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { spotsOf } from './conflicts.js';

export const personLine = (p, note) => html`${avatar(p)}<span>${fullName(p)}<small>${note}</small></span>`;

const firstNames = (ix, ids) =>
  ids.map((id) => ix.byId.get(id).first_name || fullName(ix.byId.get(id))).join(', ');

/** An entry on a list: who, closest relatives, the file and the number. */
export function entryLine({ data, ix }, p) {
  const relatives = [
    [tr`parents`, ix.parents(p.id)],
    [tr`partners`, ix.partners(p.id)],
    [tr`children`, ix.children(p.id)],
  ]
    .filter(([, ids]) => ids.length)
    .slice(0, 2)
    .map(([title, ids]) => `${title}: ${firstNames(ix, ids)}`);
  const about = [p.maiden_name && tr`born ${p.maiden_name}`, ...relatives].filter(Boolean).join(' · ');
  return html`${avatar(p)}<span
      >${nameWithYears(p)}<small>${about}</small><small>${spotsOf(data, p)}</small></span
    >`;
}

/** The same top of the card when viewing and editing. On a phone it stays in place and the card can be pulled down by it. */
export const closeButton = html`<div class="tools card-top">
  <button type="button" class="pill round plain" data-close aria-label="Close card" title="Close card">
    ${icon('close')}
  </button>
</div>`;
