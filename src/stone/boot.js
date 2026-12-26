/* Starts the stone on the page's face. */
(function () {
  const root = document.querySelector('[data-stone]');
  if (!root || !window.CarvedStone || !window.WebGL2RenderingContext) return;
  window.CarvedStone.mount(root, { noDamage: root.hasAttribute('data-lost') });
})();
