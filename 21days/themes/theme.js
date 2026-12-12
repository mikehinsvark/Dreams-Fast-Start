/* Shared DBR viewing preference; no changes to coaching or milestone storage. */
(function () {
  'use strict';
  var root = document.documentElement;
  var key = 'dbr-faststart-theme';
  var button;
  var requested = new URLSearchParams(location.search).get('theme');
  function readTheme() {
    try { return localStorage.getItem(key) === 'light' ? 'light' : 'dark'; }
    catch (_) { return 'dark'; }
  }
  function applyTheme(value) {
    var light = value === 'light';
    root.dataset.theme = light ? 'light' : 'dark';
    root.classList.toggle('dark', !light);
    root.style.colorScheme = root.dataset.theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = light ? '#f3f7fc' : '#071325';
    if (button) {
      var label = 'Switch to ' + (light ? 'dark' : 'light') + ' mode';
      button.setAttribute('aria-label', label);
      button.title = label;
      button.querySelector('[data-theme-label]').textContent = light ? 'Dark mode' : 'Light mode';
    }
  }
  if (requested === 'light' || requested === 'dark') {
    try { localStorage.setItem(key, requested); } catch (_) {}
  }
  applyTheme(requested === 'light' || requested === 'dark' ? requested : readTheme());

  function syncFooterReferralLinks() {
    var agent;
    try { agent = (localStorage.getItem('dreams-agent-id') || '').trim().toUpperCase(); }
    catch (_) { agent = ''; }
    if (/^\d{4}$/.test(agent)) agent = 'AA' + agent;
    document.querySelectorAll('.dbr-21-footer a[data-referral-original]').forEach(function (link) {
      var url = new URL(link.dataset.referralOriginal, location.origin);
      if (/^AA\d{4}$/.test(agent)) url.searchParams.set('refid', agent);
      var next = url.toString();
      if (link.href !== next) link.href = next;
    });
  }
  function mountToggle() {
    var header = document.querySelector('.topbar');
    if (!header || header.querySelector('[data-theme-toggle]')) return;
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'dbr-theme-toggle';
    button.setAttribute('data-theme-toggle', '');
    button.innerHTML = '<svg class="theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg><svg class="theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M20.5 14.5A9 9 0 0 1 9.5 3.5 9 9 0 1 0 20.5 14.5Z"/></svg><span data-theme-label></span>';
    header.insertBefore(button, header.querySelector('.menu-button'));
    applyTheme(root.dataset.theme);
    var initialHash = location.hash;
    if (initialHash) {
      var revealSection = function () {
        if (location.hash !== initialHash) return;
        var target;
        try { target = document.getElementById(decodeURIComponent(initialHash.slice(1))); }
        catch (_) { return; }
        if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
      };
      requestAnimationFrame(revealSection);
      if (document.fonts) document.fonts.ready.then(revealSection);
    }
    button.addEventListener('click', function () {
      var value = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(value);
      try { localStorage.setItem(key, value); } catch (_) {}
      // A shared ?theme= link must not override the visitor's next chosen mode.
      if (new URLSearchParams(location.search).has('theme')) {
        var url = new URL(location.href);
        url.searchParams.delete('theme');
        history.replaceState(history.state, '', url.pathname + url.search + url.hash);
      }
    });
  }
  function start() {
    document.querySelectorAll('.dbr-21-footer a[href*="refid="]').forEach(function (link) {
      link.dataset.referralOriginal = link.href;
    });
    mountToggle();
    syncFooterReferralLinks();
    var app = document.getElementById('root');
    if (app) new MutationObserver(function () {
      mountToggle();
      syncFooterReferralLinks();
    }).observe(app, { childList: true, characterData: true, subtree: true });
    document.addEventListener('click', function (event) {
      if (event.target instanceof Element && event.target.closest('.agent-form button')) {
        setTimeout(syncFooterReferralLinks, 0);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  addEventListener('storage', function (event) {
    if (event.key === key || event.key === null) applyTheme(readTheme());
    if (event.key === 'dreams-agent-id' || event.key === null) syncFooterReferralLinks();
  });
  addEventListener('pageshow', function (event) {
    if (event.persisted) { applyTheme(readTheme()); syncFooterReferralLinks(); }
  });
})();
