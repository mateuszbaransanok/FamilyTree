const isMovable = (row) => 'file' in row.dataset;
const orderOf = (list) => [...list.children].map((row) => row.dataset.file).join();

/** Reordering by the [data-grip] handle: with a mouse, a finger or the arrow keys. */
export function sortable(list, onChange) {
  let dragged = null;
  let orderBefore = '';

  list.addEventListener('pointerdown', (event) => {
    const grip = event.target.closest('[data-grip]');
    if (!grip || event.button) return;
    dragged = grip.closest('li');
    orderBefore = orderOf(list);
    grip.setPointerCapture(event.pointerId);
    dragged.classList.add('drag');
  });
  list.addEventListener('pointermove', (event) => {
    if (!dragged) return;
    const rows = [...list.children].filter((row) => row !== dragged);
    const isBelowPointer = (row) => {
      const { top, height } = row.getBoundingClientRect();
      return event.clientY < top + height / 2;
    };
    const next =
      rows.find((row) => isMovable(row) && isBelowPointer(row)) ||
      rows.find((row) => !isMovable(row)) ||
      null;
    if (dragged.nextElementSibling !== next) list.insertBefore(dragged, next);
  });

  const drop = () => {
    if (!dragged) return;
    dragged.classList.remove('drag');
    dragged = null;
    if (orderOf(list) !== orderBefore) onChange();
  };
  list.addEventListener('pointerup', drop);
  list.addEventListener('pointercancel', drop);

  list.addEventListener('keydown', (event) => {
    const row = event.target.closest('[data-grip]')?.closest('li');
    if (!row || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const isUp = event.key === 'ArrowUp';
    const neighbour = isUp ? row.previousElementSibling : row.nextElementSibling;
    if (!neighbour || !isMovable(neighbour)) return;
    if (isUp) neighbour.before(row);
    else neighbour.after(row);
    onChange(row.dataset.file);
  });
}
