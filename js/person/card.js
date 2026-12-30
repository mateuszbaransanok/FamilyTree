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
import { ageWarnings, yearWarnings } from './age-check.js';
import {
  conflictsOf,
  differOnlyInDetail,
  fromFiles,
  missingIn,
  otherValues,
  warningLine,
} from './conflicts.js';
import { closeButton, relativeChip } from './entry.js';
import { filesLine } from './files-section.js';
import { kindName, sourced } from './labels.js';
import { RELATIONS, filesWithout, kindDiffsOf, kindOf, relationWord, relatives } from './relations.js';

const photoLink = (photo, content) =>
  html`<a href="${photoUrl(photo)}" target="_blank" rel="noopener">${content}</a>`;

/** The photo leads to the person in the tree, as the card may cover them or they may be far away. */
const header = (p, others) =>
  html`<header class="person-head">
    <button type="button" class="to-tree" data-find title="Show in the tree">${avatar(p)}</button>
    <div>
      <h2>${fullName(p)}</h2>
      ${earlierSurname(p) && knownName(p) && html`<p>born ${p.birth_name}</p>`}
      ${others('first_name', 'last_name', 'birth_name', 'sex', 'photo')}
    </div>
  </header>`;

// ---- Basic information ----
/** Only what is known. An empty row stays only for what other files say or for a warning. `extra`: a list of them. */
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

/** Only the name of the town. The full one shows on hover and on the map. `fallback`: what to show when there is no name. */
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

const gravePhoto = (photo, others) =>
  photo &&
  html`${photoLink(
    photo,
    html`<img src="${photoUrl(photo)}" alt="Photo of the grave" loading="lazy" />`,
  )}${others('grave_photo')}`;

function facts(ix, p, account, others) {
  const dead = isDead(p);
  const gravePin = gravePinOf(p);
  const buried = [
    ...others('cemetery', 'grave_pin'),
    gravePhoto(p.grave_photo, others),
    gravePin && graveButtons(gravePin),
  ];
  const rows = [
    account &&
      html`<div>
        <dt>Linked Google account</dt>
        <dd>${accountValue(account)}</dd>
      </div>`,
    fact(tr`Date of birth`, showDate(p.birth_date), [
      ...others('birth_date'),
      ...yearWarnings(p, ['birth_date']),
      ...ageWarnings(ix, p.id),
    ]),
    placeFact(p, tr`Place of birth`, 'birth_place', { extra: others('birth_place') }),
    placeFact(p, tr`Place of residence`, 'address', { extra: others('address') }),
    dead &&
      fact(tr`Date of death`, showDate(p.death_date), [
        ...others('death'),
        ...yearWarnings({ ...p, deceased: dead }, ['death_date']),
      ]),
    dead &&
      placeFact(p, tr`Place of burial`, 'cemetery', {
        fallback: gravePin && tr`marked on the map`,
        extra: buried,
        hasPin: !gravePin,
      }),
    p.bio &&
      html`<div>
        <dt>Note</dt>
        <dd><span class="bio">${p.bio}</span>${others('bio')}</dd>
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

function relativeRow({ ix, data }, id, relation, other) {
  const p = ix.byId.get(other);
  const word =
    relation === 'partner'
      ? coupleWord(ix, id, other)
      : relationWord(p.sex, relation, kindOf(ix, id, relation, other));
  const parent = relation === 'child' && otherParentNote(ix, id, other);
  const note = inOneLine(word, lifespan(p), parent);
  const without = filesWithout(data, id, relation, other);
  return html`<li>
    ${relativeChip(p, note)}
    ${kindDiffsOf(data, id, relation, other).map((diff) =>
      warningLine(sourced(fromFiles([data.files[diff.file].name]), kindName(relation, diff.kind))),
    )}
    ${without.length > 0 && warningLine(missingIn(data, without))}
  </li>`;
}

const skippedParent = ({ ix, data }, { parent, file }) =>
  html`${warningLine(
      html`${fullName(ix.byId.get(parent))}<small
          >${data.files[file].name} lists this person as a parent, which does not fit the rest. If it is
          someone from the list, link them while editing.</small
        >`,
    )}<button class="btn small" data-open="${parent}">Open</button>`;

function relationSection(app, id, relation) {
  const ids = relatives(app.ix, id, relation);
  const skipped = relation === 'parent' ? app.data.skipped.filter((s) => s.child === id) : [];
  if (!ids.length && !skipped.length) return ''; // the card shows only what is known
  return html`<section>
    <h3>${RELATIONS[relation].title}</h3>
    ${
      ids.length > 0 &&
      html`<ul class="rel">
        ${ids.map((other) => relativeRow(app, id, relation, other))}
      </ul>`
    }
    ${skipped.map((s) => skippedParent(app, s))}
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

/** `count` also includes conflicts in relationships, which are not in `conflicts`. */
function conflictText(count, conflicts, canEdit) {
  return count === conflicts.size && differOnlyInDetail(conflicts)
    ? html`<span
        >Some files give less exact data, e.g. only a year or one of two first
        names.${canEdit && tr` Make it the same while editing.`}</span
      >`
    : html`<span>The files have conflicting data.${canEdit && tr` Fix it while editing.`}</span>`;
}

export function renderCard(el, app, id) {
  const { ix, access, data } = app;
  const p = ix.byId.get(id);
  const canEdit = access.editable.has(id);
  const account = access.accounts[id];
  const conflicts = conflictsOf(data, id);
  const others = (...fields) => otherValues(data, conflicts, fields);
  put(
    el,
    html`${closeButton} ${header(p, others)}
    ${
      app.conflictCounts.has(id) &&
      html`<div class="warn">
        ${icon('warn')}${conflictText(app.conflictCounts.get(id), conflicts, canEdit)}
      </div>`
    }
    ${facts(ix, p, account, others)}
    ${Object.keys(RELATIONS).map((relation) => relationSection(app, id, relation))} ${footer(app, p, canEdit)}`,
  );
  el.onchange = el.oninput = null;
  onButtons(el, {
    close: () => app.closeCard(),
    go: (other) => app.goTo(other),
    open: (other) => app.goTo(other),
    find: () => {
      if (!app.isWide) app.closePanel();
      app.tree.reveal(id);
    },
    map: (field) => app.showWindow('map', { focusId: id, field }),
  });
}
