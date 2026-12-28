// A field with a place: suggestions appear below it while typing.
import { tr } from '../i18n/i18n.js';
import { clean } from '../lib/text.js';
import { $, html } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { connectHints } from '../ui/suggestions.js';
import { localHints, onlineHints } from './place-hints.js';
import { noteRecent, remember, townQuery } from './places.js';
import { listTowns, placeLine } from './town-list.js';

const TYPING_PAUSE = 350;

const searchRow = (text) =>
  html`<li>
    <button type="button" class="chip" data-more>
      ${icon('search')}<span>${tr`Search the whole map for “${text}”`}<small>© OpenStreetMap</small></span>
    </button>
  </li>`;

/** `root`: a field with a hintList next to it. `isEnterPicking`: Enter chooses the first place. `onPick` gets the chosen text. */
export function connectPlaceField(root, { people, isEnterPicking, onPick }) {
  let online = { typed: '', hints: [] };
  let towns = [];
  let timer = 0;
  let request = new AbortController();

  const stop = () => {
    clearTimeout(timer);
    request.abort();
  };
  const canSearch = (typed) => typed.length > 1 && !!townQuery(typed); // a street alone is not sent anywhere
  const find = (text) => {
    const found = online.typed === text ? online.hints : [];
    const local = localHints(people(), $('input', root).name, clean(text)).map((x) => ({ town: x, text: x }));
    const hints = [...new Map([...found, ...local].map((hint) => [hint.text, hint])).values()];
    return hints.sort((a, b) => !!a.at - !!b.at);
  };
  const pick = ({ town, text, at }) => {
    if (at && text === town) remember(text, at);
    noteRecent(text);
    input.value = text;
    hide();
    onPick(text);
  };
  const { input, list, show, hide } = connectHints(root, {
    find,
    contentOf: ({ town }) => placeLine(town),
    extra: (text) => canSearch(clean(text)) && searchRow(clean(text)),
    isEnterPicking,
    onPick: pick,
    onHide: stop,
    handlers: {
      town: (i) => pick(towns[i]),
      more: async () => {
        stop();
        towns = await listTowns(list, clean(input.value));
      },
    },
  });
  const askOnline = async () => {
    request = new AbortController();
    const { signal } = request;
    try {
      const typed = input.value;
      const hints = await onlineHints(typed, signal);
      if (signal.aborted || !hints.length) return;
      online = { typed, hints };
      show();
    } catch (error) {
      if (!signal.aborted) console.warn(error); // the other suggestions and the full search still work
    }
  };
  input.addEventListener('focus', () => input.value || show());
  input.addEventListener('input', () => {
    stop();
    timer = setTimeout(askOnline, TYPING_PAUSE);
  });
}
