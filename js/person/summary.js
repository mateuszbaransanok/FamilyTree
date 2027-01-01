// The summary before saving: people one below another, each with what changes.
import { tr } from '../i18n/i18n.js';
import { groupBy, unique } from '../lib/collections.js';
import { html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { inOneLine } from '../lib/text.js';
import { personLine } from './entry.js';
import { groupSteps, linkSummary } from './link-summary.js';
import { changeList } from './change-list.js';

/** With more lines than this the details start collapsed. */
const MAX_OPEN_LINES = 12;

/** A field changed several times is one line: from the first value to the last. */
export function mergeLines(lines) {
  const merged = new Map();
  for (const line of lines) {
    const key = line.text || line.label;
    const earlier = merged.get(key);
    merged.set(key, earlier && !line.text ? { ...earlier, to: line.to } : line);
  }
  return [...merged.values()].filter((line) => line.text || (line.from || '') !== line.to);
}

const hasContent = (note) => !!String(note || '').trim();

/** Changes to one person, divided by the files they go to. */
function summaryOf(steps) {
  const parts = [...groupBy(steps, (step) => step.info.files || '')].map(([files, list]) => ({
    files,
    lines: mergeLines(list.flatMap((step) => step.info.lines)),
    notes: list.map((step) => step.info.note).filter(hasContent),
  }));
  return {
    person: steps[0].info.person,
    isNew: steps.some((step) => step.info.isNew),
    isRemoved: !!steps.at(-1).card.onlyRemove,
    parts,
    count: parts.reduce((sum, { lines }) => sum + lines.length, 0),
    hasNotes: parts.some(({ notes }) => notes.length > 0),
  };
}

function stateOf({ isNew, isRemoved, count, parts }, hasOnePlace) {
  const files = !hasOnePlace && parts.length === 1 && parts[0].files;
  const state = stateText({ isNew, isRemoved, count });
  return { ...state, label: files ? inOneLine(state.label, files) : state.label };
}

function stateText({ isNew, isRemoved, count }) {
  if (isRemoved) return { name: 'trash', label: tr`Removed` };
  if (isNew) return { name: 'plus', label: tr`New person` };
  return { name: 'edit', label: tr`Changes: ${count}` };
}

const placeLine = (files) => html`<p class="muted">Will be saved to: <b>${files}</b></p>`;

function personSummary(summary, { isOpen, hasOnePlace }) {
  const { person, parts, count, hasNotes, isRemoved } = summary;
  const { name, label } = stateOf(summary, hasOnePlace);
  const isSplit = !hasOnePlace && parts.length > 1; // otherwise the file is in the line of the person, or below all
  return html`<details class="change" ${(isOpen || hasNotes) && html`open`}>
    <summary>
      ${personLine(person, label)}
      <i class="state-mark ${isRemoved && 'removed'}">${icon(name)}</i>
    </summary>
    <div>
      ${!count && html`<p class="muted">The changes cancel each other out.</p>`}
      ${parts.map(
        ({ files, lines, notes }) =>
          html`${isSplit && files && placeLine(files)}${lines.length > 0 && changeList(lines)}${notes}`,
      )}
    </div>
  </details>`;
}

/** Everything that changes for linked people, file by file: relations and sharing join the data of the same file. */
export function linkedParts({ parts, fileName }, steps) {
  const others = [...groupBy(steps, (step) => step.info.files || fileName)].map(([title, list]) => ({
    title,
    lines: mergeLines(list.flatMap((step) => step.info.lines.filter((line) => !line.isData))),
  }));
  return [...groupBy([...others, ...parts], ({ title }) => title)]
    .map(([title, list]) => ({ title, lines: list.flatMap(({ lines }) => lines) }))
    .filter(({ lines }) => lines.length);
}

/** Linked people are one position, with the changes divided by files. */
function linkedPeople(summary, steps, { isOpen }) {
  const { person, names } = summary;
  const parts = linkedParts(summary, steps);
  return html`<details class="change" ${isOpen && html`open`}>
    <summary>
      ${personLine(person, tr`Linked: ${names.join(' + ')}`)}
      <i class="state-mark">${icon('link')}</i>
    </summary>
    <div>
      ${!parts.length && html`<p class="muted">The changes cancel each other out.</p>`}
      ${parts.map(
        ({ title, lines }) =>
          html`<h4>${icon('table')}${title}</h4>
            ${changeList(lines)}`,
      )}
      ${steps.map((step) => step.info.note).filter(hasContent)}
    </div>
  </details>`;
}

export function changesSummary(store) {
  const people = groupSteps(store.steps).map((group) => ({
    steps: group.steps,
    linked: linkSummary(store, group),
    ...summaryOf(group.steps),
  }));
  const isOpen = people.reduce((sum, { count }) => sum + count, 0) <= MAX_OPEN_LINES;
  const places = unique(
    people
      .filter(({ linked }) => !linked)
      .flatMap(({ parts }) => parts.map(({ files }) => files))
      .filter(Boolean),
  );
  const hasOnePlace = places.length === 1 && !people.some(({ linked }) => linked);
  return html`${people.length > 1 && html`<p class="muted">${tr`People: ${people.length}`} <help-tip>Click a person to see or hide the details.</help-tip></p>`}
    <div class="changes">
      ${people.map((summary) =>
        summary.linked
          ? linkedPeople(summary.linked, summary.steps, { isOpen })
          : personSummary(summary, { isOpen, hasOnePlace }),
      )}
    </div>
    ${hasOnePlace && placeLine(places[0])}`;
}
