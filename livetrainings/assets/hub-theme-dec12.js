/* DBR hub viewing mode. Original dark CSS stays the source of truth. */
(function () {
  'use strict';
  var KEY = 'dbr-livetrainings:theme';
  var root = document.documentElement;
  var theme = 'dark';
  var control;
  var status;
  try {
    var saved = window.localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark') theme = saved;
  } catch (_) { /* Viewing mode still works when browser storage is unavailable. */ }

  function apply(next, persist, announce) {
    theme = next === 'light' ? 'light' : 'dark';
    root.dataset.theme = theme;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'light' ? '#e6eef7' : '#000713';
    if (persist) {
      try { window.localStorage.setItem(KEY, theme); } catch (_) {}
    }
    if (control) {
      var target = theme === 'light' ? 'dark' : 'light';
      control.setAttribute('aria-label', 'Switch to ' + target + ' viewing mode');
      control.setAttribute('title', 'Switch to ' + target + ' viewing mode');
      control.setAttribute('aria-pressed', String(theme === 'light'));
      control.querySelector('.dbr-theme-toggle__label').textContent = target === 'light' ? 'Light' : 'Dark';
      control.querySelector('[data-icon="sun"]').toggleAttribute('hidden', target !== 'light');
      control.querySelector('[data-icon="moon"]').toggleAttribute('hidden', target !== 'dark');
    }
    if (status && announce) status.textContent = (theme === 'light' ? 'Light' : 'Dark') + ' viewing mode enabled.';
  }

  apply(theme, false, false);
  function mount() {
    if (document.getElementById('dbrThemeToggle')) return;
    var bar = document.createElement('div');
    bar.className = 'dbr-theme-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Viewing mode');
    bar.innerHTML = '<div class="dbr-theme-bar__inner"><span class="dbr-theme-bar__caption">Viewing mode</span>' +
      '<button type="button" id="dbrThemeToggle" class="dbr-theme-toggle">' +
      '<svg data-icon="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/></svg>' +
      '<svg data-icon="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20.6 14.5A9 9 0 0 1 9.5 3.4a9 9 0 1 0 11.1 11.1Z"/></svg>' +
      '<span class="dbr-theme-toggle__label"></span></button>' +
      '<span class="dbr-theme-status" role="status" aria-live="polite"></span></div>';
    document.body.insertBefore(bar, document.body.firstChild);
    control = document.getElementById('dbrThemeToggle');
    status = bar.querySelector('.dbr-theme-status');
    control.addEventListener('click', function () { apply(theme === 'dark' ? 'light' : 'dark', true, true); });
    apply(theme, false, false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
  window.addEventListener('storage', function (event) {
    if (event.key === KEY) apply(event.newValue === 'light' ? 'light' : 'dark', false, true);
  });
}());
