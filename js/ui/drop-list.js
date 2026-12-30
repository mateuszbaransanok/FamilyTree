// <drop-list>: a choice from a list, instead of <select>, whose list looks different in every browser. It takes the same
// <option> elements, which may have a `data-note`, belongs to its form and label, has a `value`, and sends `input` and `change`.
// The focus stays on the field, also while the list is open.
import { $, $$, html, put } from './dom.js';
import { icon } from './icons.js';

const MARGIN = 8; // to the edges of the screen
const GAP = 4; // between the field and the list
const HIGHEST = 480;
const TYPING_PAUSE = 700;
const OPENING = /^(Enter| |ArrowDown|ArrowUp)$/;

let lastId = 0;

const row = ({ value, label, note }, i, { id, current }) =>
  html`<li
    class="chip"
    role="option"
    id="${id}-${i}"
    data-at="${i}"
    aria-selected="${String(value === current)}"
  >
    <span>${label}</span>${note && html`<small>${note}</small>`}${value === current && icon('check')}
  </li>`;

class DropList extends HTMLElement {
  static formAssociated = true;

  #internals = this.attachInternals();
  #id = `drop-list-${(lastId += 1)}`;
  #options = [];
  #value = '';
  #active = 0;
  #open = null; // stops listening to the page, while the list is open
  #typed = { text: '', time: 0 };

  constructor() {
    super();
    this.addEventListener('click', (event) => this.#click(event));
    this.addEventListener('keydown', (event) => this.#press(event));
    this.addEventListener('focusout', () => this.#hide());
    this.addEventListener('mousedown', (event) => {
      if (event.target.closest('.dropdown')) event.preventDefault(); // it would take the focus away
    });
    this.addEventListener('pointermove', ({ target }) => {
      const option = target.closest('[data-at]');
      if (option) this.#activate(+option.dataset.at);
    });
  }

  connectedCallback() {
    const isOff = this.hasAttribute('disabled');
    this.tabIndex = isOff ? -1 : 0;
    this.role = 'combobox';
    this.ariaHasPopup = 'listbox';
    this.ariaExpanded = 'false';
    this.ariaDisabled = String(isOff);
    this.setAttribute('aria-controls', this.#id);
    if ($('option', this)) this.read();
  }

  /** Called by the browser when the field or the form part around it is turned off or on. */
  formDisabledCallback(isOff) {
    this.tabIndex = isOff ? -1 : 0;
    this.ariaDisabled = String(isOff);
    if (isOff) this.#hide();
  }

  disconnectedCallback() {
    this.#hide();
  }

  get name() {
    return this.getAttribute('name') ?? '';
  }

  get value() {
    return this.#value;
  }

  /** Takes over the <option> elements inside, at the start and after they were replaced. */
  read() {
    this.#hide();
    const options = $$('option', this);
    this.#options = options.map(({ value, textContent, dataset }) => ({
      value,
      label: textContent.trim(),
      note: dataset.note,
    }));
    this.#take((options.find((option) => option.hasAttribute('selected')) ?? options[0])?.value ?? '');
  }

  get #list() {
    return $('.dropdown', this);
  }

  #take(value) {
    this.#value = value;
    this.#internals.setFormValue(value);
    const label = this.#options.find((option) => option.value === value)?.label;
    put(
      this,
      html`<span>${label}</span>
        <ul class="dropdown" id="${this.#id}" role="listbox" popover="manual"></ul>`,
    );
  }

  #pick(i) {
    const { value } = this.#options[i];
    this.#hide();
    if (value === this.#value) return;
    this.#take(value);
    for (const type of ['input', 'change']) this.dispatchEvent(new Event(type, { bubbles: true }));
  }

  // ---- The list ----
  #show() {
    if (this.#open || !this.#options.length || this.matches(':disabled')) return;
    const list = this.#list;
    put(
      list,
      this.#options.map((option, i) => row(option, i, { id: this.#id, current: this.#value })),
    );
    list.showPopover();
    this.ariaExpanded = 'true';
    this.#open = new AbortController();
    const { signal } = this.#open;
    const place = ({ target }) => target !== list && this.#place();
    document.addEventListener('scroll', place, { capture: true, signal });
    window.addEventListener('resize', place, { signal });
    const leave = ({ target }) => !this.contains(target) && this.#hide(); // an iPhone keeps the focus after a tap outside
    document.addEventListener('pointerdown', leave, { capture: true, signal });
    this.#place();
    this.#activate(
      Math.max(
        0,
        this.#options.findIndex(({ value }) => value === this.#value),
      ),
      true,
    );
  }

  #hide() {
    if (!this.#open) return;
    this.#open.abort();
    this.#open = null;
    this.ariaExpanded = 'false';
    this.removeAttribute('aria-activedescendant');
    if (this.#list?.matches(':popover-open')) this.#list.hidePopover();
  }

  /** Below the field, or above it when there is more room. */
  #place() {
    const { style, scrollHeight } = this.#list;
    const { left, top, bottom, width } = this.getBoundingClientRect();
    const [above, below] = [top, innerHeight - bottom].map((room) => room - GAP - MARGIN);
    const isBelow = below >= Math.min(scrollHeight, HIGHEST) || below >= above;
    style.minWidth = `${width}px`;
    style.maxHeight = `${Math.min(HIGHEST, isBelow ? below : above)}px`;
    style.top = isBelow ? `${bottom + GAP}px` : 'auto';
    style.bottom = isBelow ? 'auto' : `${innerHeight - top + GAP}px`;
    const most = document.documentElement.clientWidth - this.#list.offsetWidth - MARGIN;
    style.left = `${Math.max(MARGIN, Math.min(left, most))}px`;
  }

  #activate(i, isScrolling = false) {
    this.#active = i;
    for (const option of $$('[data-at]', this.#list))
      option.classList.toggle('active', +option.dataset.at === i);
    this.setAttribute('aria-activedescendant', `${this.#id}-${i}`);
    if (isScrolling) $('.active', this.#list)?.scrollIntoView({ block: 'nearest' });
  }

  // ---- Mouse, finger and keyboard ----
  #click(event) {
    event.preventDefault(); // the label around would click the field again
    const option = event.target.closest('[data-at]');
    if (option) this.#pick(+option.dataset.at);
    else if (event.target.closest('.dropdown')) return;
    else if (this.#open) this.#hide();
    else {
      this.focus({ preventScroll: true });
      this.#show();
    }
  }

  #press(event) {
    const { key } = event;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (key === 'Tab') {
      this.#hide();
      return;
    }
    const isTyping = key.length === 1 && (key !== ' ' || event.timeStamp - this.#typed.time < TYPING_PAUSE);
    if (isTyping) this.#find(key, event.timeStamp);
    else if (this.#open) {
      const last = this.#options.length - 1;
      const to = { ArrowDown: this.#active + 1, ArrowUp: this.#active - 1, Home: 0, End: last }[key];
      if (to != null) this.#activate(Math.max(0, Math.min(last, to)), true);
      else if (key === 'Enter' || key === ' ') this.#pick(this.#active);
      else if (key === 'Escape') this.#hide();
      else return;
    } else if (OPENING.test(key)) this.#show();
    else return;
    event.preventDefault(); // Escape would also close the dialog, and arrows scroll it
  }

  /** Typing goes to the option that starts like that. */
  #find(key, time) {
    const isLater = time - this.#typed.time >= TYPING_PAUSE;
    const text = (isLater ? key : this.#typed.text + key).toLocaleLowerCase();
    this.#typed = { text, time };
    this.#show();
    const i = this.#options.findIndex(({ label }) => label.toLocaleLowerCase().startsWith(text));
    if (this.#open && i >= 0) this.#activate(i, true);
  }
}

export const defineDropList = () => customElements.define('drop-list', DropList);
