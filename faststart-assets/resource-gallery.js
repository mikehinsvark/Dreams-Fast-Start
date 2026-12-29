(function () {
  'use strict';
  var dialog = document.getElementById('gp-lightbox');
  if (!dialog) return;
  var image = document.getElementById('gp-lb-image');
  var stage = document.getElementById('gp-lb-stage');
  var zoom = document.getElementById('gp-lb-zoom');
  var thumbnails = document.getElementById('gp-lb-thumbnails');
  var growth = [
    ['images/growth-plan/gp-01-cover.png', 'DBR Growth Plan — Complete System Overview'],
    ['images/growth-plan/gp-02-faststart.png', 'DBR Fast Start — AI Agent Team Setup'],
    ['images/growth-plan/gp-03-dreamscloud.png', 'Dreams Cloud CRM — GoHighLevel Platform'],
    ['images/growth-plan/gp-04-engagerpro.png', 'Engager Pro — Facebook DM Automation'],
    ['images/growth-plan/gp-05-partnerprogram.png', 'Dreams Partner Program — Partner. Grow. Dream Big.'],
    ['images/growth-plan/gp-06-salesconnector.png', 'Sales Connector — LinkedIn Outreach'],
    ['images/growth-plan/gp-07-aiassistants.png', 'DBR AI Assistants — Your 24/7 AI Power Team'],
    ['images/growth-plan/gp-08-socialmedia.png', 'Social Media — Auto Post & Manage'],
    ['images/growth-plan/gp-09-craigslist.png', 'Craigslist — Recruiting Playbook']
  ];
  growth.forEach(function (item) {
    item[2] = 'faststart-assets/gallery-previews/' + item[0].split('/').pop().replace(/\.png$/, '.webp');
  });
  var resources = Array.from(document.querySelectorAll('#tab-calc .fs-resource-preview img')).map(function (img) {
    return [img.getAttribute('data-full-src') || img.getAttribute('src'), img.alt, img.getAttribute('src')];
  });
  var items = growth, index = 0, opener = null, oldOverflow = '', savedX = 0, savedY = 0;
  var active = false, zoomed = false, touchStart = null;
  var backgroundState = [];
  var originalChClose = window.closeChImg;
  if (typeof originalChClose === 'function') window.closeChImg = function () {
    var chamber = document.getElementById('ch-lightbox');
    if (chamber && chamber.classList.contains('ch-lb-open')) originalChClose();
  };

  function resetZoom() {
    zoomed = false;
    dialog.classList.remove('is-zoomed');
    image.style.width = '';
    zoom.textContent = '＋ Zoom in';
    zoom.setAttribute('aria-pressed', 'false');
    stage.scrollTop = 0;
    stage.scrollLeft = 0;
  }
  function show() {
    resetZoom();
    image.src = items[index][0];
    image.alt = items[index][1];
    document.getElementById('gp-lb-title').textContent = items[index][1];
    document.getElementById('gp-lb-counter').textContent = (index + 1) + ' of ' + items.length;
    Array.from(thumbnails.children).forEach(function (button, i) {
      button.classList.toggle('active', i === index);
      button.setAttribute('aria-current', i === index ? 'true' : 'false');
    });
    var selected = thumbnails.children[index];
    if (selected) thumbnails.scrollLeft = selected.offsetLeft - thumbnails.offsetLeft - thumbnails.clientWidth / 2 + selected.offsetWidth / 2;
  }
  function buildThumbnails() {
    thumbnails.replaceChildren();
    items.forEach(function (item, i) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'gp-lb-dot';
      button.setAttribute('aria-label', 'View image ' + (i + 1) + ': ' + item[1]);
      button.title = item[1];
      var thumb = document.createElement('img');
      thumb.src = item[2] || item[0];
      thumb.alt = '';
      var number = document.createElement('span');
      number.textContent = String(i + 1);
      button.append(thumb, number);
      button.addEventListener('click', function () { window.gpLbGoTo(i); });
      thumbnails.appendChild(button);
    });
  }
  function open(list, selected, trigger, label) {
    if (!active) {
      opener = trigger || document.activeElement;
      oldOverflow = document.body.style.overflow;
      savedX = window.scrollX;
      savedY = window.scrollY;
      backgroundState = Array.from(document.body.children).filter(function (element) {
        return element !== dialog && !/^(SCRIPT|STYLE|LINK)$/.test(element.tagName);
      }).map(function (element) { var state = [element, element.inert]; element.inert = true; return state; });
    }
    items = list;
    index = Math.max(0, Math.min(list.length - 1, Number(selected) || 0));
    document.getElementById('gp-lb-back-label').textContent = 'Back to ' + label;
    buildThumbnails();
    dialog.classList.add('active');
    dialog.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    document.body.classList.add('fs-viewer-open');
    active = true;
    show();
    dialog.querySelector('.fs-viewer-back').focus({preventScroll: true});
  }
  window.gpLbOpen = function (selected, trigger) {
    if (trigger && trigger.classList.contains('gp-cover-hero')) trigger = trigger.querySelector('button');
    open(growth, selected, trigger, 'Growth');
  };
  window.fsResourceOpen = function (selected, trigger) { open(resources, selected, trigger, 'Resources'); };
  window.gpLbClose = function () {
    if (!active) return;
    active = false;
    dialog.classList.remove('active');
    dialog.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = oldOverflow;
    document.body.classList.remove('fs-viewer-open');
    backgroundState.forEach(function (state) { state[0].inert = state[1]; });
    backgroundState = [];
    resetZoom();
    if (opener && opener.isConnected) opener.focus({preventScroll: true});
    window.scrollTo({left: savedX, top: savedY, behavior: 'instant'});
  };
  window.gpLbGoTo = function (selected) {
    if (!active) return;
    index = (selected + items.length) % items.length;
    show();
  };
  window.gpLbNext = function () { window.gpLbGoTo(index + 1); };
  window.gpLbPrev = function () { window.gpLbGoTo(index - 1); };
  window.fsViewerZoom = function () {
    if (!image.complete || !image.naturalWidth) return;
    if (zoomed) { resetZoom(); return; }
    zoomed = true;
    dialog.classList.add('is-zoomed');
    image.style.width = Math.max(stage.clientWidth - 32, Math.min(1600, image.naturalWidth)) + 'px';
    zoom.textContent = '⊖ Fit image';
    zoom.setAttribute('aria-pressed', 'true');
  };
  stage.addEventListener('click', function (event) {
    if (event.target === stage || event.target.id === 'gp-lb-img-wrap') window.gpLbClose();
  });
  document.addEventListener('focusin', function (event) {
    if (active && !dialog.contains(event.target)) dialog.querySelector('.fs-viewer-back').focus({preventScroll: true});
  });
  document.addEventListener('keydown', function (event) {
    if (!active) return;
    if (event.key === 'Escape') { event.preventDefault(); window.gpLbClose(); }
    else if (!zoomed && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      if (event.key === 'ArrowRight') window.gpLbNext(); else window.gpLbPrev();
    } else if (!zoomed && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      window.gpLbGoTo(event.key === 'Home' ? 0 : items.length - 1);
    }
  });
  stage.addEventListener('touchstart', function (event) {
    touchStart = !zoomed && event.touches.length === 1 ? {x: event.touches[0].clientX, y: event.touches[0].clientY} : null;
  }, {passive: true});
  stage.addEventListener('touchend', function (event) {
    if (!touchStart || zoomed || !event.changedTouches.length) return;
    var dx = event.changedTouches[0].clientX - touchStart.x;
    var dy = event.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (dx < 0) window.gpLbNext(); else window.gpLbPrev();
    }
    touchStart = null;
  }, {passive: true});
  // A navigation action must never leave a modal blocking another training tab.
  window.addEventListener('hashchange', function () { if (active) window.gpLbClose(); });
})();
