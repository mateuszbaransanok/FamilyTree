// A list that drops down from a field while typing.
const MARGIN = 12;
const MIN_HEIGHT = 120;

/** The list ends above the on-screen keyboard, which covers a part of the page without making it smaller. */
function fitAboveKeyboard(list) {
  const { height, offsetTop } = window.visualViewport;
  const room = offsetTop + height - list.getBoundingClientRect().top - MARGIN;
  list.style.setProperty('--room', `${Math.max(room, MIN_HEIGHT)}px`);
}

export function showList(list) {
  list.hidden = false;
  fitAboveKeyboard(list);
}

/**
 * `hide` runs when the focus leaves both the field and the list.
 * An iPhone does not focus a tapped button, so without `onmousedown` the list would be gone before the tap counts.
 */
export function hideOnLeaving(root, list, hide) {
  list.onmousedown = (event) => event.preventDefault();
  root.addEventListener('focusout', ({ relatedTarget }) => {
    if (!root.contains(relatedTarget)) hide();
  });
}
