/* Apply the saved appearance before styles render, on every hub route. */
(function () {
  'use strict';
  const key = 'dreams-hub-theme';
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let saved;
  try { saved = localStorage.getItem(key); } catch (_) { /* Private browsing. */ }
  let explicit = saved === 'light' || saved === 'dark';

  function apply(theme) {
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    const button = document.querySelector('.theme-toggle');
    if (button) {
      const next = theme === 'dark' ? 'light' : 'dark';
      button.setAttribute('aria-label', 'Switch to ' + next + ' mode');
      button.querySelector('span').textContent = next === 'light' ? 'Light mode' : 'Dark mode';
      button.hidden = false;
    }
  }
  apply(explicit ? saved : system.matches ? 'dark' : 'light');

  document.addEventListener('DOMContentLoaded', function () {
    apply(root.dataset.theme);
    const button = document.querySelector('.theme-toggle');
    if (!button) return;
    button.addEventListener('click', function () {
      const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      explicit = true;
      apply(theme);
      try { localStorage.setItem(key, theme); } catch (_) { /* Keep the current view usable. */ }
    });
  });
  system.addEventListener('change', function (event) {
    if (!explicit) apply(event.matches ? 'dark' : 'light');
  });
  window.addEventListener('storage', function (event) {
    if (event.key !== key) return;
    explicit = event.newValue === 'light' || event.newValue === 'dark';
    apply(explicit ? event.newValue : system.matches ? 'dark' : 'light');
  });
})();
