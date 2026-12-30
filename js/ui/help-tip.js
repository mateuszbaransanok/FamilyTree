// <help-tip>How it works</help-tip>: a question mark in a circle, next to what it explains. The text shows after pointing at it, on a phone after
// a tap, and on the keyboard with the focus. Only for explanations: a state, an error or a consequence has to be seen at once.
// <help-tip kind="warn">: a triangle next to the name of a field that is to correct, the triangle seen at once, what is wrong behind it.
import { tr } from '../i18n/i18n.js';
import { icon } from './icons.js';

const MARGIN = 8; // to the edges of the screen
const GAP = 4; // between the icon and the text
const LEAVING_TIME = 150; // to move the pointer from the icon to the text

let lastId = 0;

class HelpTip extends HTMLElement {
  #button = null;
  #text = null;
  #open = null; // stops listening to the page, while the text is shown
  #leaving = 0;
  #pointer = '';

  connectedCallback() {
    if (this.#button) return; // moved to another place on the page
    this.#text = document.createElement('span');
    this.#text.append(...this.childNodes);
    this.#text.id = `help-tip-${(lastId += 1)}`;
    this.#text.role = 'tooltip';
    this.#text.popover = 'manual';
    this.#button = document.createElement('button');
    this.#button.type = 'button';
    const isWarning = this.getAttribute('kind') === 'warn';
    this.#button.ariaLabel = isWarning ? tr`What is wrong` : tr`Explanation`;
    this.#button.setAttribute('aria-describedby', this.#text.id);
    this.#button.innerHTML = icon(isWarning ? 'warn' : 'help');
    this.append(this.#button, this.#text);

    this.addEventListener('pointerenter', ({ pointerType }) => pointerType === 'mouse' && this.#show());
    this.addEventListener('pointerleave', ({ pointerType }) => {
      if (pointerType === 'mouse') this.#leaving = setTimeout(() => this.#hide(), LEAVING_TIME);
    });
    this.#button.addEventListener('pointerdown', ({ pointerType }) => (this.#pointer = pointerType));
    this.#button.addEventListener('click', () => {
      if (this.#open && this.#pointer !== 'mouse') this.#hide();
      else this.#show();
      this.#pointer = '';
    });
    this.#button.addEventListener('focus', () => this.#button.matches(':focus-visible') && this.#show());
    this.#button.addEventListener('blur', () => this.#hide());
  }

  disconnectedCallback() {
    this.#hide();
  }

  #show() {
    clearTimeout(this.#leaving);
    if (this.#open) return;
    this.#text.showPopover();
    this.#place();
    this.#open = new AbortController();
    const { signal } = this.#open;
    const options = { capture: true, signal };
    document.addEventListener('scroll', () => this.#hide(), options);
    window.addEventListener('resize', () => this.#hide(), { signal });
    document.addEventListener('pointerdown', ({ target }) => !this.contains(target) && this.#hide(), options);
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          event.preventDefault(); // it would also close the dialog
          this.#hide();
        }
      },
      options,
    );
  }

  #hide() {
    clearTimeout(this.#leaving);
    if (!this.#open) return;
    this.#open.abort();
    this.#open = null;
    if (this.#text.matches(':popover-open')) this.#text.hidePopover();
  }

  /** Below the icon, or above it when there is no room, and never outside the screen. */
  #place() {
    const { left, width, top, bottom } = this.#button.getBoundingClientRect();
    const { offsetWidth, offsetHeight, style } = this.#text;
    const isBelow = bottom + GAP + offsetHeight + MARGIN <= innerHeight;
    const most = document.documentElement.clientWidth - offsetWidth - MARGIN;
    style.top = `${isBelow ? bottom + GAP : Math.max(MARGIN, top - GAP - offsetHeight)}px`;
    style.left = `${Math.max(MARGIN, Math.min(left + width / 2 - offsetWidth / 2, most))}px`;
  }
}

export const defineHelpTip = () => customElements.define('help-tip', HelpTip);
