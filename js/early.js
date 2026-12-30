// Runs before the first paint, so that the page does not flash white or change its width. Not a module, because modules wait for the whole page.
try {
  if (localStorage.getItem('familytree-theme') === 'dark') document.documentElement.dataset.theme = 'dark';
  if (localStorage.getItem('familytree-width') === 'limited')
    document.documentElement.dataset.width = 'limited';
} catch {
  // without the storage the page stays light and takes the whole screen
}

// The bar of the phone's browser has the colour of the top bar, in both themes.
(() => {
  const page = document.documentElement;
  const meta = document.querySelector('meta[name="theme-color"]');
  const paint = () => (meta.content = getComputedStyle(page).getPropertyValue('--card').trim() || '#ffffff');
  paint();
  new MutationObserver(paint).observe(page, { attributeFilter: ['data-theme'] });
})();
