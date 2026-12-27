// Filling in forms without a mouse: Tab goes through every choice and scrolls the form, and Enter takes a choice.
import { $$ } from './dom.js';

const isRadio = (el) => el?.matches?.('input[type="radio"]');
const groupOf = (radio) => $$(`input[name="${radio.name}"]`, radio.form ?? document);

/** Enter would otherwise send the whole form. */
function takeWithEnter(event) {
  const { target } = event;
  if (target.matches('input:is([type="radio"], [type="checkbox"], [type="file"])')) target.click();
  else if (target.matches('select')) target.showPicker?.();
  else return;
  event.preventDefault();
}

/** Browsers scroll only when a field is out of sight, so the next ones would stay hidden below the edge. */
function showInTheMiddle(el) {
  if (!el.closest('.panel, dialog')) return;
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: isCalm ? 'auto' : 'smooth' });
}

export function connectFormKeys() {
  /** 1 or -1 while the focus moves with Tab or Shift+Tab, otherwise 0. */
  let step = 0;

  document.addEventListener('keydown', (event) => {
    step = 0;
    if (event.defaultPrevented) return;
    if (event.key === 'Tab') step = event.shiftKey ? -1 : 1;
    if (event.key === 'Enter') takeWithEnter(event);
    if (!step || !isRadio(event.target)) return;
    // Browsers stop only at one radio button of a group.
    const group = groupOf(event.target);
    const next = group[group.indexOf(event.target) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
  document.addEventListener('pointerdown', () => {
    step = 0;
  });
  document.addEventListener('focusin', ({ target, relatedTarget }) => {
    if (!step) return;
    if (isRadio(target)) {
      const group = groupOf(target);
      if (!group.includes(relatedTarget)) group.at(step > 0 ? 0 : -1).focus();
    }
    showInTheMiddle(document.activeElement);
  });
}
