// What the window for copying and removing people says about the changes, also in the question before saving.
import { warnBox } from '../ui/feedback.js';
import { updatedIn } from '../data/transfer-plan.js';
import { nameWithYears } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { unique } from '../lib/collections.js';
import { changeList } from '../person/change-list.js';
import { LABELS, showSample } from '../person/labels.js';
import { html } from '../ui/dom.js';
import { inOneLine } from '../lib/text.js';

export const peopleNames = (data, ids) => [...ids].map((id) => nameWithYears(data.byId.get(id))).join(', ');

/** What copying changes in one file, in a few words. */
export const aboutCopy = (plan) => {
  const updated = updatedIn(plan).length;
  const relations = plan.related.length + plan.rekinded.length;
  return inOneLine(
    plan.added.length > 0 && tr`added: ${plan.added.length}`,
    updated > 0 && tr`updated: ${updated}`,
    relations > 0 && tr`relations: ${relations}`,
  );
};

const changeLine = (data, { id, field, from, to }) => ({
  label: `${nameWithYears(data.byId.get(id))} · ${LABELS[field]}`,
  from: from && showSample(field, from),
  to: to && showSample(field, to),
});

export function copySummary(data, plans) {
  const aboutFile = ({ i, plan }) => {
    const isNew = new Set(plan.added);
    const changes = plan.changes.filter(({ id }) => !isNew.has(id));
    return html`<p><b>${data.files[i].name}</b>: ${aboutCopy(plan)}</p>
      ${
        changes.length > 0 &&
        html`<details ${changes.length <= 6 && html`open`}>
          <summary>${tr`What will change: ${changes.length}`}</summary>
          ${changeList(changes.map((change) => changeLine(data, change)))}
        </details>`
      }`;
  };
  const separate = unique(plans.flatMap(({ plan }) => plan.separate));
  return html`${plans.map(aboutFile)}
  ${
    separate.length > 0 &&
    warnBox(
      tr`Will be in the tree twice, because there is no year and no relative to recognise them by: ${peopleNames(data, separate)}.`,
    )
  }`;
}

export function removalSummary(data, files, { staying, gone, lost, removedFrom }) {
  const left = unique([...staying.values()].flatMap((ids) => [...ids]));
  const pairs = lost.map((pair) => pair.map((id) => nameWithYears(data.byId.get(id))).join(' – ')).join(', ');
  return html`<ul class="bullets">
      ${files.map((i) => html`<li><b>${data.files[i].name}</b>: ${tr`removed: ${removedFrom(i).length}`}</li>`)}
    </ul>
    ${left.length > 0 && html`<p>Will stay, because they connect the files: ${peopleNames(data, left)}.</p>`}
    ${
      gone.length > 0 &&
      warnBox(tr`Will disappear from the tree together with their relations: ${peopleNames(data, gone)}.`)
    }
    ${lost.length > 0 && warnBox(tr`These relations will be lost: ${pairs}.`)} `;
}
