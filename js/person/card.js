import { gravePinOf } from '../data/fields.js';
import { earlierSurname } from '../data/match.js';
import { showDate } from '../family/dates.js';
import { coupleWord } from '../family/kin.js';
import { parentWord } from '../family/kinds.js';
import { fullName, isDead, knownName, lifespan } from '../family/names.js';
import { tr } from '../i18n/i18n.js';
import { inOneLine, mailUrl } from '../lib/text.js';
import { directionsUrl } from '../map/links.js';
import { shortPlace } from '../map/place-hints.js';
import { avatar } from '../ui/avatar.js';
import { html, onButtons, put } from '../ui/dom.js';
import { iconButton, iconLink } from '../ui/icon-button.js';
import { icon } from '../ui/icons.js';
import { photoUrl } from '../ui/images.js';
import { hasWrongDates } from './age-check.js';
import { conflictsOf, differOnlyInDetail, doubleParents, parentErrors } from './conflicts.js';
import { alikeLine, othersLike } from './alike-note.js';
import { cardTop, openPrevious } from './card-trail.js';
import { relativeChip } from './entry.js';
import { filesLine } from './files-section.js';
import { RELATIONS, kindOf, relationWord, relatives, skippedRelatives } from './relations.js';

const photoLink = (photo, content) =>
  html`<a href="${photoUrl(photo)}" target="_blank" rel="noopener">${content}</a>`;

/** The photo leads to the person in the tree, as the card may cover them or they may be far away. What other files say shows only while editing. */
const header = (p) =>
  html`<header class="person-head">
    <button type="button" class="to-tree" data-find title="Show in the tree">${avatar(p)}</button>
    <div>
      <h2>${fullName(p)}</h2>
      ${earlierSurname(p) && knownName(p) && html`<p>born ${p.birth_name}</p>`}
    </div>
  </header>`;

// ---- Basic information ----
/** Only what is known. An empty row stays only for a warning. `extra`: a list of them. */
const fact = (label, value, extra = []) =>
  (value || extra.some(Boolean)) &&
  html`<div>
    <dt>${label}</dt>
    <dd>${value ? html`<span>${value}</span>` : html`<span class="none">not given</span>`}${extra}</dd>
  </div>`;

const withButton = (value, button) => html`<span class="with-button"><span>${value}</span>${button}</span>`;

const accountValue = (email) =>
  withButton(
    email,
    html`${iconLink('mail', tr`Write an e-mail`, mailUrl(email), {
      label: tr`Write an e-mail: ${email}`,
      isOutside: false,
    })}`,
  );

/** Without the county and the region. The full name shows on hover and on the map. `fallback`: what to show when there is no name. */
function placeFact(p, label, field, { fallback = '', extra = [], hasPin = true }) {
  if (!p[field]) return fact(label, fallback, extra);
  const name = shortPlace(p[field]);
  const value = html`<span title="${p[field]}">${name}</span>`;
  const button = iconButton('pin', tr`Show on the map`, html`data-map="${field}"`, {
    label: tr`Show on the map: ${name}`,
  });
  return fact(label, hasPin ? withButton(value, button) : value, extra);
}

const graveButtons = (at) =>
  html`<div class="pair">
    <button class="btn" data-map>${icon('pin')}<span>On the map</span></button>
    <a class="btn" href="${directionsUrl(at)}" target="_blank" rel="noopener"
      >${icon('directions')}<span>Directions</span></a
    >
  </div>`;

const gravePhoto = (photo) =>
  photo && photoLink(photo, html`<img src="${photoUrl(photo)}" alt="Photo of the grave" loading="lazy" />`);

function facts(ix, p, account) {
  const dead = isDead(p);
  const gravePin = gravePinOf(p);
  const buried = [gravePhoto(p.grave_photo), gravePin && graveButtons(gravePin)];
  const rows = [
    account &&
      html`<div>
        <dt>Linked Google account</dt>
        <dd>${accountValue(account)}</dd>
      </div>`,
    fact(tr`Date of birth`, showDate(p.birth_date)),
    placeFact(p, tr`Place of birth`, 'birth_place', {}),
    placeFact(p, tr`Place of residence`, 'address', {}),
    dead && fact(tr`Date of death`, showDate(p.death_date)),
    dead &&
      placeFact(p, tr`Place of burial`, 'cemetery', {
        fallback: gravePin && tr`marked on the map`,
        extra: buried,
        hasPin: !gravePin,
      }),
    p.bio &&
      html`<div>
        <dt>Note</dt>
        <dd><span class="bio">${p.bio}</span></dd>
      </div>`,
  ].filter(Boolean);
  return (
    rows.length > 0 &&
    html`<section>
      <h3>Basic details</h3>
      <dl class="facts">${rows}</dl>
    </section>`
  );
}

// ---- Family ----
/** The other parent of a child, when they are not on the list of partners. */
function otherParentNote(ix, id, child) {
  const other = ix.otherParent(id, child);
  if (!other || ix.partners(id).includes(other)) return '';
  const p = ix.byId.get(other);
  return `${parentWord(p.sex, ix.parentKind(other, child))}: ${fullName(p)}`;
}

function relativeRow({ ix }, id, relation, other) {
  const p = ix.byId.get(other);
  const word =
    relation === 'partner'
      ? coupleWord(ix, id, other)
      : relationWord(p.sex, relation, kindOf(ix, id, relation, other));
  const parent = relation === 'child' && otherParentNote(ix, id, other);
  const note = inOneLine(word, lifespan(p), parent);
  return html`<li>${relativeChip(p, note)}</li>`;
}

/** Someone whom the tree leaves out, so that the warning below is about people on the list. */
function skippedRow({ ix }, relation, { other, kind }) {
  const p = ix.byId.get(other);
  return html`<li>${relativeChip(p, inOneLine(relationWord(p.sex, relation, kind), lifespan(p)))}</li>`;
}

function relationSection(app, id, relation) {
  const ids = relatives(app.ix, id, relation);
  const skipped = skippedRelatives(app, id, relation);
  const errors = relation === 'parent' ? parentErrors(app, id) : [];
  if (!ids.length && !skipped.length && !errors.length) return ''; // the card shows only what is known
  return html`<section>
    <h3>${RELATIONS[relation].title}</h3>
    ${
      ids.length + skipped.length > 0 &&
      html`<ul class="rel">
        ${ids.map((other) => relativeRow(app, id, relation, other))}
        ${skipped.map((entry) => skippedRow(app, relation, entry))}
      </ul>`
    }
    ${errors}
  </section>`;
}

// ---- Footer ----
function footer(app, p, canEdit) {
  const { data } = app;
  const files = filesLine(data, p);
  if (!files && canEdit) return '';
  return html`<footer>
    ${files}
    ${
      !canEdit &&
      html`<p>
        You can only view this person. Their data can be corrected by someone who may edit the file.
      </p>`
    }
  </footer>`;
}

/**
 * What is to correct, without the details, which show while editing. `count`: conflicts of the files, also in
 * relationships, which are not in `conflicts`. `isWrong`: a date cannot be right, `hasDoubleParents`: two biological mothers or fathers.
 */
function fixText(count, conflicts, { isWrong, hasDoubleParents }, canEdit) {
  const isDetail = count === conflicts.size && differOnlyInDetail(conflicts);
  const parts = [
    count > 0 &&
      (isDetail
        ? tr`Some files give less exact data, e.g. only a year or one of two first names.`
        : tr`The files have conflicting data.`),
    hasDoubleParents && tr`There can be one biological mother and one biological father.`,
    isWrong && tr`Some dates cannot be right.`,
    canEdit && tr`Correct it while editing.`,
  ];
  return html`<span>${parts.filter(Boolean).join(' ')}</span>`;
}

export function renderCard(el, app, id) {
  const { ix, access, data } = app;
  const p = ix.byId.get(id);
  const canEdit = access.editable.has(id);
  const account = access.accounts[id];
  const conflicts = conflictsOf(data, id);
  const doubled = doubleParents(data).filter(({ child }) => child === id).length; // not a difference between files
  const count = (app.conflictCounts.get(id) ?? 0) - doubled;
  const isWrong = hasWrongDates(ix, id);
  put(
    el,
    html`${cardTop(app)} ${header(p)}
    ${
      (count > 0 || isWrong || doubled > 0) &&
      html`<div class="warn">
        ${icon('warn')}${fixText(count, conflicts, { isWrong, hasDoubleParents: doubled > 0 }, canEdit)}
      </div>`
    }
    ${alikeLine(othersLike(app, p))} ${facts(ix, p, account)}
    ${Object.keys(RELATIONS).map((relation) => relationSection(app, id, relation))} ${footer(app, p, canEdit)}`,
  );
  el.onchange = el.oninput = null;
  onButtons(el, {
    close: () => app.closeCard(),
    previous: () => openPrevious(app),
    go: (other) => app.goTo(other),
    find: () => {
      if (!app.isWide) app.closePanel();
      app.tree.reveal(id);
    },
    map: (field) => app.showWindow('map', { focusId: id, field }),
  });
}
