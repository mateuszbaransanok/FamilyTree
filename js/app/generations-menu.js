// Opened from the bottom bar: which generations the chart shows.
import { yearOf } from '../family/dates.js';
import { tr } from '../i18n/i18n.js';
import { connectSlider, generationSlider, isWhole, numbersShown } from '../person/generation-slider.js';
import { generationScale } from '../person/scope.js';
import { $, html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const MOST_NUMBERS = 12; // more of them would not fit below the slider

export const generationsButton = () =>
  html`<button data-generations popovertarget="generations-menu" title="Choose which generations to show">
    ${icon('sliders')}<span class="label">Range of generations</span><b class="chosen-range" hidden></b>
  </button>`;

export const generationsMenu = () =>
  html`<div class="bar-menu generations-menu" id="generations-menu" popover></div>`;

const scaleOf = ({ ix, filter }) => generationScale(ix, filter);

/** The numbers of the generations are on the button only when some are hidden. */
export function drawGenerationsButton(tree) {
  const scale = scaleOf(tree);
  const button = $('[data-generations]');
  const chosen = $('.chosen-range', button);
  chosen.hidden = isWhole(scale);
  chosen.textContent = isWhole(scale) ? '' : numbersShown(scale);
  button.setAttribute(
    'aria-label',
    isWhole(scale) ? tr`Range of generations` : tr`Generations shown: ${numbersShown(scale)}`,
  );
}

function aboutPeople(tree) {
  const ids = tree.visibleIds();
  const years = ids.map((id) => +yearOf(tree.ix.byId.get(id).birth_date)).filter(Boolean);
  if (!years.length) return tr`People: ${ids.length}`;
  const [from, to] = [Math.min(...years), Math.max(...years)];
  return tr`People: ${ids.length}, born ${from === to ? from : `${from}–${to}`}`;
}

function numbersBelow({ numbers }) {
  const last = numbers.length - 1;
  if (!last) return '';
  const all = numbers.map((number, i) => ({ number, at: i / last }));
  const shown = all.length > MOST_NUMBERS ? [all[0], all.at(-1)] : all;
  return html`<div class="numbers" aria-hidden="true">
    ${shown.map(({ number, at }) => html`<span style="--at:${at}">${number}</span>`)}
  </div>`;
}

/** `onOpen` places the menu above the bar. */
export function connectGenerations(tree, { onOpen }) {
  const menu = $('#generations-menu');
  menu.addEventListener('beforetoggle', ({ newState }) => {
    if (newState !== 'open') return;
    put(menu, html`${generationSlider()} ${numbersBelow(scaleOf(tree))} <small></small>`);
    const drawPeople = () => ($('small', menu).textContent = aboutPeople(tree));
    const draw = connectSlider(menu, {
      isLive: true,
      scaleNow: () => scaleOf(tree),
      onRange: (range) => {
        tree.setFilter({ ...tree.filter, range });
        drawPeople();
      },
    });
    draw();
    drawPeople();
    onOpen(menu);
  });
}
