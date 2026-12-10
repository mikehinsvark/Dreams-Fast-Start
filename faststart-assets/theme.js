/* Runs before paint; all training routes share the same preference. */
(function () {
  'use strict';
  var key = 'dbr-faststart-theme', root = document.documentElement, timer;
  function saved() { try { return localStorage.getItem(key) === 'light' ? 'light' : 'dark'; } catch (_) { return 'dark'; } }
  function apply(value, animate) {
    var light = value === 'light';
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('fs-theme-changing'); clearTimeout(timer);
      timer = setTimeout(function () { root.classList.remove('fs-theme-changing'); }, 300);
    }
    root.dataset.theme = light ? 'light' : 'dark'; root.style.colorScheme = root.dataset.theme;
    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      var label = 'Switch to ' + (light ? 'dark' : 'light') + ' mode';
      button.setAttribute('aria-label', label); button.title = label;
      button.querySelector('[data-theme-label]').textContent = light ? 'Dark mode' : 'Light mode';
    });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = light ? '#f3f7fc' : '#071325';
  }
  apply(saved());
  document.addEventListener('DOMContentLoaded', function () {
    apply(root.dataset.theme);
    document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
      button.addEventListener('click', function () {
        var value = root.dataset.theme === 'dark' ? 'light' : 'dark'; apply(value, true);
        try { localStorage.setItem(key, value); } catch (_) {}
      });
    });
  });
  addEventListener('storage', function (event) { if (event.key === key || event.key === null) apply(saved(), true); });
  addEventListener('pageshow', function (event) { if (event.persisted) apply(saved()); });
})();
