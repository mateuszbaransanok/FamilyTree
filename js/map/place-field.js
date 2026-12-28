// A field with a place: suggestions appear below it while typing.
import { tr } from '../i18n/i18n.js';
import { clean } from '../lib/text.js';
import { $, html, onButtons, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { connectList, showList } from '../ui/suggestions.js';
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

/** `root`: a field with a hintList next to it. `onPick` gets the chosen text. */
export function connectPlaceField(root, { people, onPick }) {
  const input = $('input', root);
  const list = $('[data-hints]', root);
  let hints = [];
  let towns = [];
  let timer = 0;
  let request = new AbortController();

  const stop = () => {
    clearTimeout(timer);
    request.abort();
  };
  const hide = connectList(root, input, list, stop);
  const draw = (online = []) => {
    const typed = clean(input.value);
    const canSearch = typed.length > 1 && !!townQuery(typed); // a street alone is not sent anywhere
    const local = localHints(people(), input.name, typed).map((text) => ({ town: text, text }));
    hints = [...new Map([...online, ...local].map((hint) => [hint.text, hint])).values()];
    hints.sort((a, b) => !!a.at - !!b.at);
    put(list, [
      hints.map(({ town }, i) => placeLine(town, html`data-hint="${i}"`)),
      canSearch && searchRow(typed),
    ]);
    if (hints.length || canSearch) showList(list);
    else list.hidden = true;
  };
  const askOnline = async () => {
    request = new AbortController();
    const { signal } = request;
    try {
      const online = await onlineHints(input.value, signal);
      if (!signal.aborted && online.length) draw(online);
    } catch (error) {
      if (!signal.aborted) console.warn(error); // the other suggestions and the full search still work
    }
  };
  const pick = ({ town, text, at }) => {
    if (at && text === town) remember(text, at);
    noteRecent(text);
    input.value = text;
    onPick(text);
    input.focus(); // before hiding, because the focus may be in the list
    hide();
  };

  input.addEventListener('focus', () => input.value || draw());
  input.addEventListener('input', () => {
    stop();
    draw();
    timer = setTimeout(askOnline, TYPING_PAUSE);
  });
  onButtons(list, {
    hint: (i) => pick(hints[i]),
    town: (i) => pick(towns[i]),
    more: async () => {
      stop();
      input.focus();
      stop();
      towns = await listTowns(list, clean(input.value));
    },
  });
}
