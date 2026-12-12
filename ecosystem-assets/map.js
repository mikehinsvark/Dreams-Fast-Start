/* DBR Platform Map: progressive enhancement over the complete static directory. */
(function () {
  'use strict';
  var root = document.documentElement;
  var cards = Array.from(document.querySelectorAll('.site-card'));
  var sections = Array.from(document.querySelectorAll('.cat-section'));
  var filterButtons = Array.from(document.querySelectorAll('.ctrl-btn[data-filter]'));
  var search = document.getElementById('map-search');
  var status = document.getElementById('map-results');
  var empty = document.getElementById('map-empty');
  var toggle = document.getElementById('map-theme-toggle');
  var active = 'all';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function applyTheme(theme, announce) {
    root.dataset.theme = theme;
    if (toggle) {
      toggle.querySelector('[data-sun]').hidden = theme === 'light';
      toggle.querySelector('[data-moon]').hidden = theme === 'dark';
      toggle.querySelector('[data-theme-label]').textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
      toggle.setAttribute('aria-label', 'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' viewing mode');
      toggle.setAttribute('aria-pressed', String(theme === 'light'));
      toggle.title = toggle.getAttribute('aria-label');
    }
    if (announce) document.getElementById('map-theme-status').textContent = (theme === 'light' ? 'Light' : 'Dark') + ' viewing mode enabled.';
  }
  applyTheme(root.dataset.theme === 'light' ? 'light' : 'dark', false);
  if (toggle) toggle.addEventListener('click', function () {
    var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
    try { localStorage.setItem('dbr-ecosystem-theme', next); } catch (_) {}
  });

  function setExpanded(card, expanded) {
    card.classList.toggle('expanded', expanded);
    card.querySelector('.card-top').setAttribute('aria-expanded', String(expanded));
  }
  function safeHash(id, push) {
    try { history[push ? 'pushState' : 'replaceState'](null, '', '#' + encodeURIComponent(id)); } catch (_) {}
  }
  window.toggleCard = function (button) {
    var card = button.closest('.site-card');
    var next = !card.classList.contains('expanded');
    setExpanded(card, next);
    if (next) safeHash(card.id, false);
    else if (decodeHash() === card.id) safeHash(card.dataset.cat, false);
  };
  cards.forEach(function (card) {
    var button = card.querySelector('.card-top');
    button.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        window.toggleCard(button);
      }
    });
  });
  window.expandAll = function () { cards.filter(function (card) { return !card.hidden; }).forEach(function (card) { setExpanded(card, true); }); };
  window.collapseAll = function () { cards.forEach(function (card) { setExpanded(card, false); }); safeHash(active === 'all' ? 'ecosystem' : active, false); };

  function updateView() {
    var query = search ? search.value.trim().toLowerCase() : '';
    var matched = 0;
    cards.forEach(function (card) {
      var text = [card.querySelector('.card-name').textContent, card.querySelector('.card-domain').textContent, card.querySelector('.card-desc').textContent].join(' ').toLowerCase();
      card.hidden = (active !== 'all' && card.dataset.cat !== active) || (query && text.indexOf(query) < 0);
      if (!card.hidden) matched++;
    });
    sections.forEach(function (section) {
      var total = section.querySelectorAll('.site-card').length;
      var visible = Array.from(section.querySelectorAll('.site-card')).filter(function (card) { return !card.hidden; }).length;
      section.hidden = visible === 0;
      section.style.removeProperty('display');
      section.querySelector('.cat-count').textContent = query ? visible + ' OF ' + total + ' SITES' : total + ' SITES';
    });
    filterButtons.forEach(function (button) {
      var selected = button.dataset.filter === active;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    var label = active === 'all' ? 'All categories' : sections.find(function (section) { return section.dataset.cat === active; }).querySelector('.cat-title').textContent.trim();
    if (status) status.textContent = matched + ' of ' + cards.length + ' platforms · ' + label + (query ? ' · Search: ' + search.value.trim() : '');
    if (empty) empty.hidden = matched !== 0;
  }
  window.filterCat = function (category) {
    active = sections.some(function (section) { return section.dataset.cat === category; }) ? category : 'all';
    updateView();
    safeHash(active === 'all' ? 'ecosystem' : active, false);
  };
  if (search) search.addEventListener('input', updateView);
  document.getElementById('map-reset').addEventListener('click', function () {
    search.value = '';
    active = 'all';
    updateView();
    safeHash('ecosystem', false);
    search.focus();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
      event.preventDefault();
      search.focus();
    }
  });

  function decodeHash() {
    try { return decodeURIComponent(location.hash.slice(1)); } catch (_) { return ''; }
  }
  function openHash(scroll) {
    var id = decodeHash();
    if (!id) return;
    var target = document.getElementById(id);
    if (!target) return;
    if (target.classList.contains('cat-section')) {
      active = target.dataset.cat;
      search.value = '';
      updateView();
    } else if (target.classList.contains('site-card')) {
      active = 'all';
      search.value = '';
      updateView();
      setExpanded(target, true);
    } else if (id === 'ecosystem') {
      active = 'all';
      updateView();
    }
    if (scroll) requestAnimationFrame(function () { target.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth', block: 'start' }); });
  }
  document.querySelectorAll('.network-node, .category-permalink, .card-deeplink, .explore-map').forEach(function (link) {
    link.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      safeHash(link.hash.slice(1), true);
      openHash(true);
    });
  });
  window.addEventListener('hashchange', function () { openHash(true); });
  window.addEventListener('popstate', function () { openHash(true); });
  var scrollTop = document.getElementById('scrollTop');
  function updateScrollTop() { scrollTop.classList.toggle('visible', window.scrollY > 500); }
  window.addEventListener('scroll', updateScrollTop, { passive: true });
  scrollTop.onclick = function () { window.scrollTo({ top: 0, behavior: reduceMotion ? 'instant' : 'smooth' }); };
  updateView();
  openHash(true);
  updateScrollTop();
})();
