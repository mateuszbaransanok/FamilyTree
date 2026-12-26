const DOUBLE_PRESS = 400;
const DOUBLE_PRESS_COVERED = 280;

/**
 * One click on an avatar opens the person's card, two make them the root of the tree.
 * `isCovered`: on a phone the card would cover the person before the second tap, so we wait a moment there.
 */
export function pressHandler({ onSingle, onDouble, isCovered }) {
  let last = null;
  const cancel = () => {
    clearTimeout(last?.timer);
    last = null;
  };
  const press = (id) => {
    const isDouble = last?.id === id;
    cancel();
    if (isDouble) {
      onDouble(id);
      return;
    }
    const wait = isCovered();
    if (!wait) onSingle(id);
    const timer = setTimeout(
      () => {
        last = null;
        if (wait) onSingle(id);
      },
      wait ? DOUBLE_PRESS_COVERED : DOUBLE_PRESS,
    );
    last = { id, timer };
  };
  return { press, cancel };
}
