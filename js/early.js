// Runs before the first paint, so that the page does not flash white. Not a module, because modules wait for the whole page.
try {
  if (localStorage.getItem('familytree-theme') === 'dark') document.documentElement.dataset.theme = 'dark';
} catch {
  // without the storage the page stays light
}
