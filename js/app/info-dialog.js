// Help, about the app and the privacy policy in one window. The last two are also pages of their own, for Google and for links.
import { lang, tr } from '../i18n/i18n.js';
import { dialog } from '../ui/dialog.js';
import { $, $$, html, onButtons, put } from '../ui/dom.js';
import { helpText } from './help.js';

const TABS = { help: tr`Help`, about: tr`About the app`, privacy: tr`Privacy policy` };
const PAGE_LINK = /^(about|privacy)\.html/;

export const pageLinks = html`<nav class="page-links muted">
  <a href="about.html">About the app</a><a href="privacy.html">Privacy policy</a>
</nav>`;

const tabButton =
  (current) =>
  ([key, label]) =>
    html`<button type="button" data-tab="${key}" aria-pressed="${String(key === current)}">${label}</button>`;

/** The text of a page in the chosen language, without its main heading, which is the title of the window. */
async function pageText(name) {
  const response = await fetch(`${name}.html`);
  if (!response.ok) throw new Error(`${name}.html: ${response.status}`);
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const article = $(`#${lang}`, page);
  $('h1', article).remove();
  $$('a[href^="http"]', article).forEach((link) => {
    link.target = '_blank';
    link.rel = 'noopener';
  });
  return article;
}

const missingText = (name) =>
  html`<p class="err">The text could not be loaded.</p>
    <p><a href="${name}.html" target="_blank">Open it on a separate page</a></p>`;

export function infoDialog(tab = 'help') {
  const el = dialog(
    html`<h2></h2>
      <div class="seg"></div>
      <div class="text"></div>`,
    { className: 'page' },
  );
  const text = $('.text', el);
  let shown;
  const show = async (name) => {
    shown = el.dataset.window = name;
    put($('h2', el), TABS[name]);
    put($('.seg', el), Object.entries(TABS).map(tabButton(name)));
    put(text, name === 'help' ? helpText() : '');
    $('.dialog-body', el).scrollTop = 0;
    if (name === 'help') return;
    const article = await pageText(name).catch(() => null);
    if (shown !== name) return;
    if (article) text.replaceChildren(...article.childNodes);
    else put(text, missingText(name));
  };
  onButtons(el, { tab: show });
  show(tab);
}

/** Links to the pages open in the window. With Ctrl or Cmd they open as usual, in a new tab. */
export function connectPageLinks() {
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a:not([target])');
    const name = PAGE_LINK.exec(link?.getAttribute('href') || '')?.[1];
    if (!name || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const tab = $(`dialog[open] [data-tab="${name}"]`);
    if (tab) tab.click();
    else infoDialog(name);
  });
}
