// Theme and language: the same buttons on the top bar and on the first screen. The width of the page: only in the menu.
import { LANGS, lang, setLang, tr } from '../i18n/i18n.js';
import { localStore } from '../lib/storage.js';
import { $, html, put } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

const THEME_KEY = 'familytree-theme'; // js/early.js reads it too
const page = document.documentElement;
const isDark = () => page.dataset.theme === 'dark';
const themeAction = () => (isDark() ? tr`Light mode` : tr`Dark mode`);
const themeFace = () => html`${icon(isDark() ? 'sun' : 'moon')}<span class="label">${themeAction()}</span>`;

/** On a very wide screen everything can stay closer together, in a column in the middle. */
const WIDTH_KEY = 'familytree-width'; // js/early.js reads it too
const isLimited = () => page.dataset.width === 'limited';
const widthAction = () => (isLimited() ? tr`Full width` : tr`Limited width`);
const widthFace = () =>
  html`${icon(isLimited() ? 'wide' : 'narrow')}<span class="label">${widthAction()}</span>`;
export const widthButton = () =>
  html`<button data-width-switch title="Limited width suits very wide screens">${widthFace()}</button>`;

function switchWidth(button) {
  if (isLimited()) delete page.dataset.width;
  else page.dataset.width = 'limited';
  localStore.setItem(WIDTH_KEY, isLimited() ? 'limited' : 'full');
  put(button, widthFace());
}

const FLAGS = {
  pl: html`<path fill="#fff" d="M0 0h24v12H0z" /><path fill="#dc143c" d="M0 12h24v12H0z" />`,
  en: html`<path fill="#012169" d="M0 0h24v24H0z" />
    <path stroke="#fff" stroke-width="4.6" d="M0 0l24 24M24 0L0 24" />
    <path stroke="#c8102e" stroke-width="1.8" d="M0 0l24 24M24 0L0 24" />
    <path stroke="#fff" stroke-width="7.6" d="M12 0v24M0 12h24" />
    <path stroke="#c8102e" stroke-width="4.4" d="M12 0v24M0 12h24" />`,
};
const flag = (code) => html`<svg class="flag" viewBox="0 0 24 24" aria-hidden="true">${FLAGS[code]}</svg>`;

const languageOption = ([code, name]) =>
  html`<li>
    <button class="chip" data-lang="${code}" lang="${code}" aria-current="${String(code === lang)}">
      ${flag(code)}<span>${name}</span>${code === lang && icon('check')}
    </button>
  </li>`;

export const preferenceButtons = () =>
  html`<button data-theme-switch title="${themeAction()}" aria-label="${themeAction()}">
      ${themeFace()}
    </button>
    <details class="lang">
      <summary title="Language" aria-label="Language">
        ${flag(lang)}<span class="label">${LANGS[lang]}</span>
      </summary>
      <ul class="dropdown">
        ${Object.entries(LANGS).map(languageOption)}
      </ul>
    </details>`;

function switchTheme(button) {
  if (isDark()) delete page.dataset.theme;
  else page.dataset.theme = 'dark';
  localStore.setItem(THEME_KEY, isDark() ? 'dark' : 'light');
  button.title = button.ariaLabel = themeAction();
  put(button, themeFace());
}

function closeLanguages(target) {
  const list = $('.lang[open]');
  if (list && !list.contains(target)) list.open = false;
}

/** `canLeave` asks about unsaved changes, because switching the language reloads the page. */
async function switchLanguage(code, canLeave) {
  closeLanguages();
  if (code === lang || !(await canLeave())) return;
  setLang(code);
  location.reload();
}

export function connectPreferences(root, canLeave) {
  page.lang = lang;
  root.addEventListener('click', ({ target }) => {
    const button = target.closest('[data-theme-switch], [data-width-switch], [data-lang]');
    if (!button) return;
    if ('lang' in button.dataset) switchLanguage(button.dataset.lang, canLeave);
    else if ('widthSwitch' in button.dataset) switchWidth(button);
    else switchTheme(button);
  });
  document.addEventListener('pointerdown', ({ target }) => closeLanguages(target));
  document.addEventListener('focusin', ({ target }) => closeLanguages(target));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !$('.lang[open]')) return;
    event.preventDefault();
    closeLanguages();
    $('.lang summary').focus();
  });
}
