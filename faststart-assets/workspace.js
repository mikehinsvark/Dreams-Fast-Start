(function () {
  'use strict';
  var root = document.documentElement, sidebar = document.querySelector('.fs-sidebar');
  var menu = document.querySelector('[data-open-menu]'), close = document.querySelector('[data-close-menu]');
  var backdrop = document.querySelector('.fs-backdrop'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  var narrow = matchMedia('(max-width: 1000px)');
  function syncSidebarAccess(){var hidden=narrow.matches&&!root.classList.contains('fs-menu-visible');sidebar.inert=hidden;if(hidden)sidebar.setAttribute('aria-hidden','true');else sidebar.removeAttribute('aria-hidden');}
  narrow.addEventListener('change',function(){if(!narrow.matches){root.classList.remove('fs-menu-visible');menu.setAttribute('aria-expanded','false');}syncSidebarAccess();});syncSidebarAccess();
  /* Recover original supplemental panels that shared IDs and were unreachable. */
  ['pr-walktalk','pr-productmap'].forEach(function (id) {
    var panels = document.querySelectorAll('[id="'+id+'"]');
    for (var i=1;i<panels.length;i++) {
      panels[i].id = id+'-supplement-'+i; panels[i].classList.remove('sub-panel','active');
      panels[i].classList.add('fs-supplement'); panels[0].appendChild(panels[i]);
    }
  });
  var extra = document.getElementById('pr-5types'), types = document.getElementById('pr-fivetypes');
  if(extra && types){extra.classList.remove('sub-panel','active');extra.classList.add('fs-supplement');types.appendChild(extra);}
  /* Keep image galleries above any selected training panel. */
  ['ch-lightbox','gp-lightbox'].forEach(function(id){var el=document.getElementById(id);if(el){document.body.appendChild(el);el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');}});
  if(typeof window.openGallery !== 'function') window.openGallery = function(images,index){var image=images[index||0];if(image){window.openChImg(image.src,image.title);document.getElementById('ch-lightbox-img').alt=image.title||'Training infographic';}};
  var chamberDialog=document.getElementById('ch-lightbox'), galleryOpener;
  if(chamberDialog){
    chamberDialog.setAttribute('aria-label','Training infographic');
    var dismiss=document.createElement('button'); dismiss.className='fs-lightbox-close';dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Close image');
    dismiss.addEventListener('click',function(e){e.stopPropagation();window.closeChImg();});chamberDialog.appendChild(dismiss);
    var oldOpen=window.openChImg,oldClose=window.closeChImg;
    window.openChImg=function(src,caption){galleryOpener=document.activeElement;oldOpen(src,caption);document.getElementById('ch-lightbox-img').alt=caption||'Training infographic';dismiss.focus();};
    window.closeChImg=function(){var wasOpen=chamberDialog.classList.contains('ch-lb-open');oldClose();if(wasOpen&&galleryOpener&&galleryOpener.isConnected)galleryOpener.focus();};
  }
  var growthDialog=document.getElementById('gp-lightbox'),growthOpener;
  if(growthDialog&&typeof window.gpLbOpen==='function'){
    growthDialog.setAttribute('aria-label','Growth training gallery');
    var growthOpen=window.gpLbOpen,growthClose=window.gpLbClose;
    window.gpLbOpen=function(index){growthOpener=document.activeElement;growthOpen(index);growthDialog.querySelector('.gp-lb-close').focus();};
    window.gpLbClose=function(){var wasOpen=growthDialog.classList.contains('active');growthClose();if(wasOpen&&growthOpener&&growthOpener.isConnected)growthOpener.focus();};
  }
  document.addEventListener('keydown',function(e){
    if(e.key!=='Tab')return;var dialog=document.querySelector('#gp-lightbox.active,#ch-lightbox.ch-lb-open');if(!dialog)return;
    var controls=Array.from(dialog.querySelectorAll('button,[tabindex="0"]')).filter(function(el){return el.offsetWidth&&!el.disabled;});
    if(!controls.length)return;
    if(e.shiftKey&&document.activeElement===controls[0]){e.preventDefault();controls[controls.length-1].focus();}
    else if(!e.shiftKey&&document.activeElement===controls[controls.length-1]){e.preventDefault();controls[0].focus();}
  });
  document.querySelectorAll('.tab-panel table').forEach(function(table){var wrapper=document.createElement('div');wrapper.className='fs-table-scroll';table.parentNode.insertBefore(wrapper,table);wrapper.appendChild(table);});
  function setMenu(open, restore) {
    root.classList.toggle('fs-menu-visible', open); menu.setAttribute('aria-expanded', String(open));
    syncSidebarAccess(); if (open) close.focus(); else if (restore) menu.focus();
  }
  menu.addEventListener('click', function () { setMenu(!root.classList.contains('fs-menu-visible')); });
  close.addEventListener('click', function () { setMenu(false, true); });
  backdrop.addEventListener('click', function () { setMenu(false, true); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('fs-menu-visible')) setMenu(false, true);
    if (e.key === 'Tab' && root.classList.contains('fs-menu-visible')) {
      var items = Array.from(sidebar.querySelectorAll('a[href],button')).filter(function (el) { return el.offsetWidth && !el.disabled; });
      if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === items[items.length - 1]) { e.preventDefault(); items[0].focus(); }
    }
    var target = e.target.closest('[data-fs-keyboard]');
    if (target && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); target.click(); }
  });
  document.querySelectorAll('[data-fs-page]').forEach(function (button) {
    button.addEventListener('click', function () {
      var id = button.dataset.fsPage;
      var original = Array.from(document.querySelectorAll('#mainNav .nb')).find(function (el) { return el.getAttribute('onclick').includes("'" + id + "'"); });
      if (original) original.click();
      setMenu(false);
    });
  });
  document.querySelectorAll('.tab-panel [onclick]').forEach(function (el) {
    if (!/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !el.querySelector('a,button,input,select,textarea')) {
      el.setAttribute('role', 'button'); el.tabIndex = 0; el.dataset.fsKeyboard = 'true';
    }
  });
  function syncPage() {
    var active = document.querySelector('.tab-panel.active'), id = active ? active.id.replace('tab-', '') : 'home';
    document.querySelectorAll('[data-fs-page]').forEach(function (button) {
      var selected = button.dataset.fsPage === id; button.classList.toggle('is-active', selected);
      if (selected) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    });
    document.querySelectorAll('#mainNav .nb').forEach(function (button) { button.setAttribute('aria-pressed', String(button.classList.contains('active'))); });
    document.querySelectorAll('.sbtn').forEach(function (button) { button.setAttribute('aria-pressed', String(button.classList.contains('active'))); });
    clearGlow(); queueScroll();
  }
  var observer = new MutationObserver(syncPage);
  document.querySelectorAll('.tab-panel,.sub-panel,#mainNav .nb,.split-nav .sbtn').forEach(function (el) { observer.observe(el, {attributes:true,attributeFilter:['class']}); });
  var scrollPending = false, up = document.querySelector('[data-scroll-up]'), down = document.querySelector('[data-scroll-down]');
  var fill = document.querySelector('.fs-scroll-fill');
  function queueScroll() {
    if (scrollPending) return; scrollPending = true;
    requestAnimationFrame(function () {
      scrollPending = false;
      var max = Math.max(0, document.documentElement.scrollHeight - innerHeight), y = scrollY;
      up.disabled = y < 8; down.disabled = max - y < 8;
      fill.style.height = (max ? Math.min(100, y / max * 100) : 100) + '%';
    });
  }
  function step(direction) { scrollBy({top: direction * Math.max(280, innerHeight * .78), behavior:reduced.matches ? 'auto' : 'smooth'}); }
  up.addEventListener('click', function () { step(-1); }); down.addEventListener('click', function () { step(1); });
  addEventListener('scroll', queueScroll, {passive:true}); addEventListener('resize', queueScroll);
  new ResizeObserver(queueScroll).observe(document.body);
  /* One light source follows the nearest interactive surface, never intercepting input. */
  var pointer = matchMedia('(hover: hover) and (pointer: fine)'), current = null, frame = 0, point = null;
  var surfaces = '.fs-nav-item,.fs-side-note,.card,.sbox,.link-badge,.sbtn,.gbn,.telem-card,.globe-stat,.step,.pc-pkg,.ptype-card,.featured-resource-card,.ai-box,.calc-card,.script,.gp-thumb,.ch-card,.fs-card,.callout';
  function clearGlow() { if (frame) cancelAnimationFrame(frame); frame = 0; point = null; if (current) current.classList.remove('fs-glowing'); current = null; }
  document.addEventListener('pointermove', function (event) {
    if (event.pointerType !== 'mouse' || !pointer.matches || reduced.matches) { clearGlow(); return; }
    var target = event.target.closest(surfaces);
    if (!target) { clearGlow(); return; }
    if (target !== current) { clearGlow(); current = target; current.classList.add('fs-glowing'); }
    point = {x:event.clientX,y:event.clientY};
    if (!frame) frame = requestAnimationFrame(function () {
      frame = 0; if (!current || !current.isConnected || !point) return;
      var rect = current.getBoundingClientRect();
      current.style.setProperty('--glow-x', (point.x-rect.left)+'px'); current.style.setProperty('--glow-y', (point.y-rect.top)+'px');
    });
  }, {passive:true});
  document.addEventListener('pointerleave', clearGlow); document.addEventListener('pointercancel', clearGlow);
  document.addEventListener('scroll', clearGlow, {passive:true,capture:true});
  document.addEventListener('visibilitychange', clearGlow); addEventListener('blur', clearGlow);
  pointer.addEventListener('change', clearGlow); reduced.addEventListener('change', clearGlow);
  document.querySelector('[data-theme-toggle]').addEventListener('click', clearGlow);
  syncPage();
})();
