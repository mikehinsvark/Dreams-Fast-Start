// The six planes share an elliptical track. Keep text facing the viewer as
// cards pass behind the crystal and move forward over the illuminated rim.
(() => {
  'use strict';
  const menu = document.querySelector('.nav-toggle');
  const closeMenu = () => menu.setAttribute('aria-expanded', 'false');
  menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
  });
  document.addEventListener('click', e => { if (!menu.contains(e.target)) closeMenu(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      closeMenu(); menu.focus();
    }
  });
  document.addEventListener('focusin', e => { if (!e.target.closest('.header')) closeMenu(); });
  const scene = document.querySelector('.scene');
  const orbit = scene.querySelector('.orbit');
  const tiles = [...scene.querySelectorAll('.tile')];
  const play = scene.querySelector('[data-play]');
  const status = scene.querySelector('#carousel-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canHover = matchMedia('(hover: hover)');
  const step = 2 * Math.PI / tiles.length;
  let running = !reduced.matches;
  let turn = 0, from = 0, destination = 0, elapsed = 0, duration = 0;
  let previous = 0, idle = 0, time = 0, frame = 0;
  let hovering = false, focused = false, dragging = false, onscreen = true;
  let manual = false;
  const visible = () => onscreen && !document.hidden;
  const auto = () => running && !hovering && !focused && !dragging;

  function project() {
    tiles.forEach((tile, i) => {
      const a = (i - .5 + turn) * step;
      const depth = -Math.cos(a);
      const side = Math.sin(a);
      // Widen the far end of the track to leave both rear titles in view.
      const radius = 34.55 + depth * depth * (12.9 - 16.8 * depth);
      const x = 50 + radius * side;
      const y = 46.1 + 32.2 * depth + (reduced.matches ? 0 : .32 * Math.sin(time * .00165 + i * 1.65));
      const size = 1 + depth * .087;
      const tilt = -side * (depth * 17 + 5.5 * side ** 4);
      const yaw = -side * (14 - 8 * depth);
      tile.style.transform = 'translate3d(' + (x - 50).toFixed(3) + 'cqw,' + ((y - 50) * .66).toFixed(3) +
        'cqw,0) perspective(78cqw) rotateY(' + yaw.toFixed(2) + 'deg) rotateZ(' + tilt.toFixed(2) +
        'deg) scale(' + size.toFixed(3) + ')';
      tile.style.zIndex = String(Math.round(20 + 14 * depth));
    });
  }

  function requestTick() {
    if (!frame && visible() && (auto() || duration)) frame = requestAnimationFrame(tick);
  }
  function refresh() {
    scene.classList.toggle('still', !auto() || !visible());
    scene.classList.toggle('paused', !running);
    const label = running ? 'Pause rotation' : 'Play rotation';
    play.setAttribute('aria-label', label);
    play.title = label;
    previous = 0;
    requestTick();
  }
  function move(delta, byHand = true) {
    from = turn;
    destination += delta;
    idle = elapsed = 0;
    manual = byHand;
    duration = reduced.matches ? 1 : byHand ? 640 : 1630;
    requestTick();
  }
  function tick(now) {
    frame = 0;
    if (!visible()) return;
    const dt = Math.min(64, now - (previous || now - 16));
    previous = now;
    if (auto()) time += dt;
    if (duration && (manual || running)) {
      elapsed += dt;
      const t = Math.min(1, elapsed / duration);
      turn = from + (destination - from) * (t*t*t*(t*(t*6-15)+10));
      if (t === 1) {
        duration = 0;
        turn = destination;
        if (manual) {
          const index = ((4-turn) % tiles.length + tiles.length) % tiles.length;
          status.textContent = tiles[index].querySelector('strong').textContent + ' at the front left';
        }
      }
    } else if (auto() && (idle += dt) > 3850) move(1, false);
    project();
    if (auto() || duration) requestTick();
  }
  scene.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => move(Number(b.dataset.step))));
  play.addEventListener('click', () => {
    running = !running;
    idle = 0;
    if (!running && duration) {
      // Settle to a readable resting position if paused between stops.
      from = turn; elapsed = 0; manual = true;
      destination = Math.round(turn);
      duration = reduced.matches ? 1 : 310;
    }
    refresh();
  });
  orbit.addEventListener('pointerover', e => {
    if (canHover.matches && e.pointerType !== 'touch' && e.target.closest('.tile')) {
      hovering = true; refresh();
    }
  });
  orbit.addEventListener('pointerout', e => {
    if (!orbit.contains(e.relatedTarget)) { hovering = false; refresh(); }
  });
  orbit.addEventListener('focusin', () => { focused = true; refresh(); });
  orbit.addEventListener('focusout', () => { focused = false; refresh(); });
  scene.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      move(e.key === 'ArrowRight' ? 1 : -1);
    }
  });

  let startX, startY, suppressClick = false;
  scene.addEventListener('pointerdown', e => {
    suppressClick = false;
    if (!e.isPrimary || e.button !== 0 || e.target.closest('.transport')) return;
    startX = e.clientX; startY = e.clientY; dragging = true;
    refresh();
  });
  addEventListener('pointerup', e => {
    if (!dragging || !e.isPrimary) return;
    dragging = false;
    const dx = e.clientX - startX;
    if (Math.abs(dx) > Math.max(27, Math.abs(e.clientY - startY))) {
      suppressClick = true;
      move(dx < 0 ? 1 : -1);
    }
    refresh();
  });
  addEventListener('pointercancel', () => { if (dragging) { dragging = false; refresh(); } });
  scene.addEventListener('click', e => {
    if (suppressClick && e.detail) {
      e.preventDefault(); e.stopPropagation(); suppressClick = false;
    }
  }, true);
  document.addEventListener('visibilitychange', refresh);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting;
      document.body.classList.toggle('show-rail', !onscreen && entry.boundingClientRect.bottom < 1);
      refresh();
    }).observe(scene);
  } else {
    document.body.classList.add('show-rail');
  }
  reduced.addEventListener('change', () => {
    running = !reduced.matches;
    if (reduced.matches) { turn = destination; duration = 0; project(); }
    refresh();
  });
  project();
  refresh();
})();
