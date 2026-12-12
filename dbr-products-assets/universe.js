(() => {
  'use strict';
  const scene = document.querySelector('.universe');
  const model = scene.querySelector('.model');
  const controls = scene.querySelector('.motion-controls');
  const toggle = controls.querySelector('.motion-toggle');
  const cards = [...scene.querySelectorAll('.orbit-card')];
  const initial = cards.map(card => Number(card.dataset.slot));
  const status = document.getElementById('slide-status');
  const mobile = matchMedia('(max-width: 720px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const dialog = document.getElementById('overview');
  const video = dialog.querySelector('video');
  const watch = document.getElementById('watch');
  let paused = reduced.matches, visible = true, hovering = false, focused = false;
  let position = 0, elapsed = 0, lastFrame = 0, frame = 0, delay = 0;
  let active = [], targetX = 0, targetY = 0, leanX = 0, leanY = 0;
  const mod = i => (i + cards.length) % cards.length;

  // Project rings tilted in 3D onto two canvases. The globe occludes the far arcs.
  const layers = [...model.querySelectorAll('canvas')].map(el => el.getContext('2d'));
  const rings = [
    { radius: .456, tilt: .24, pitch: -.236, lift: -.066, speed: .49, start: 1.9, gold: true },
    { radius: .484, tilt: -.37, pitch: .162, lift: .004, speed: -.38, start: .25, gold: false },
    { radius: .429, tilt: .285, pitch: .235, lift: .088, speed: .32, start: 4.5, gold: true }
  ];
  const tau = Math.PI * 2;
  let width, height;
  function resize() {
    width = model.clientWidth;
    height = model.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    for (const ctx of layers) {
      if (!ctx) continue;
      ctx.canvas.width = Math.round(width * dpr);
      ctx.canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    render(elapsed);
  }
  function project(r, theta) {
    const x = r.radius * Math.cos(theta);
    const y = r.radius * Math.sin(theta) * Math.sin(r.tilt);
    const z = r.radius * Math.sin(theta) * Math.cos(r.tilt);
    const perspective = width / (1 - z * .24);
    return [
      width * .5 + (x * Math.cos(r.pitch) - y * Math.sin(r.pitch)) * perspective,
      height * (.43 + r.lift) + (x * Math.sin(r.pitch) + y * Math.cos(r.pitch)) * perspective,
      z
    ];
  }
  function render(t) {
    if (!width || !height || layers.some(ctx => !ctx)) return;
    const day = document.documentElement.dataset.theme === 'light';
    layers.forEach(ctx => ctx.clearRect(0, 0, width, height));
    for (const ring of rings) {
      const color = ring.gold ? (day ? '#ffa91c' : '#ffce66') : (day ? '#00b2c5' : '#47ebff');
      const theta = t * ring.speed + ring.start;
      for (let front = 0; front < 2; front++) {
        const ctx = layers[front];
        ctx.beginPath();
        for (let i = 0; i <= 88; i++) {
          const p = project(ring, Math.PI * (i / 88 + 1 - front));
          ctx.lineTo(p[0], p[1]);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = day ? 1.4 : .9;
        ctx.globalAlpha = front && !ring.gold ? .35 : .74;
        ctx.shadowBlur = 6;
        ctx.shadowColor = color;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }
      for (let n = 0; n < 3; n++) {
        const a = theta + n * tau / 3;
        const [x, y, z] = project(ring, a);
        const ctx = layers[Number(z > 0)];
        const glow = Math.max(6, width * .016 * (1 + z));
        const gradient = ctx.createRadialGradient(x,y,0,x,y,glow);
        gradient.addColorStop(0,'#fff');
        gradient.addColorStop(.14,'#ffffec');
        gradient.addColorStop(.26,color);
        gradient.addColorStop(1,color + '00');
        ctx.fillStyle = gradient;
        ctx.fillRect(x-glow,y-glow,2*glow,2*glow);
        ctx.beginPath();
        for (let i=0; i<=10; i++) {
          const p = project(ring, a - Math.sign(ring.speed)*i*.015);
          ctx.lineTo(p[0], p[1]);
        }
        ctx.strokeStyle = '#fffce8b8';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    }
    // The pedestal casts a separate moving light on the rim.
    const ctx = layers[1];
    for (let i=0; i<26; i++) {
      const a = t * .14 + i * 2.4;
      const r = height * (.39 + (i%4) * .006);
      const x = width*.5 + r*Math.cos(a), y = height*.416 + r*Math.sin(a);
      ctx.globalAlpha = .35 + .26 * Math.cos(i + t*2);
      ctx.fillStyle = i%5 ? '#d5ffff' : '#ffdf93';
      ctx.beginPath();
      ctx.arc(x,y,Math.max(.7,width*.0019),0,tau);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Move between named slots, with two cards receding behind the globe per turn.
  function place(animate = false, dir = 1) {
    active.forEach(a => a.cancel());
    active = [];
    const narrow = mobile.matches;
    const before = cards.map(card => ({
      transform: getComputedStyle(card).transform,
      left: card.offsetLeft, top: card.offsetTop,
      slot: Number(card.dataset.slot), offset: Number(card.dataset.mobile)
    }));
    cards.forEach((card, i) => {
      card.dataset.slot = mod(initial[i] + position);
      const offset = mod(i - position + 4) - 4;
      if (narrow) {
        card.dataset.mobile = offset;
        card.style.setProperty('--offset', offset);
        card.style.setProperty('--size', offset === 0 ? 1 : .9);
        card.inert = offset !== 0;
      } else {
        delete card.dataset.mobile;
        card.inert = false;
      }
    });
    if (!animate || reduced.matches || !cards[0].animate) return;
    cards.forEach((card, i) => {
      const start = before[i];
      const end = getComputedStyle(card).transform;
      const frames = [];
      if (narrow) {
        if (Math.abs(start.offset) > 1 && Math.abs(+card.dataset.mobile) > 1) return;
        frames.push({ transform: start.transform });
      } else {
        const dx = start.left - card.offsetLeft;
        const dy = start.top - card.offsetTop;
        const tunnel = Math.abs(dx) > model.clientWidth * .4;
        const from = 'translate3d('+dx+'px,'+dy+'px,0) ' + start.transform;
        frames.push({ transform: from, opacity: 1, zIndex: 5 });
        if (tunnel) {
          const up = start.slot < 2 ? -1 : 1;
          const middle = 'translate(-50%, -50%) translate3d('+dx*.5+'px,'+model.clientHeight*.06*up+'px,0) perspective(700px) rotateY('+(dir*up*38)+'deg) scale(.57)';
          frames.push({ transform: middle, opacity: .48, zIndex: 1, offset: .5 });
        }
      }
      frames.push({ transform: end, opacity: 1, zIndex: 5 });
      active.push(card.animate(frames, {duration: narrow ? 510 : 1120, easing: 'cubic-bezier(.44,0,.18,1)'}));
    });
  }
  function turn(dir, manual) {
    position = mod(position + dir);
    place(true, dir);
    delay = 0;
    if (manual) {
      const current = mobile.matches ? cards[position] : cards.find(c => c.dataset.slot === '0');
      status.textContent = current.querySelector('strong').textContent.trim() + (mobile.matches ? ', '+(position+1)+' of 8' : ' at top left');
    }
  }
  scene.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || mobile.matches || paused || reduced.matches) return;
    const box = scene.getBoundingClientRect();
    targetX = (event.clientX - box.left) / box.width - .5;
    targetY = (event.clientY - box.top) / box.height - .5;
  });
  scene.addEventListener('pointerleave', () => { targetX = targetY = 0; });
  function tick(now) {
    frame = 0;
    const delta = lastFrame ? Math.min(80,now-lastFrame) : 32;
    if (delta >= 32) {
      lastFrame = now;
      elapsed += delta/1000;
      if (Math.abs(targetX-leanX) + Math.abs(targetY-leanY) > .001) {
        leanX += (targetX - leanX)*.18;
        leanY += (targetY - leanY)*.18;
        model.style.transform = 'perspective(1100px) rotateX(' + (-leanY*4) + 'deg) rotateY(' + (leanX*6) + 'deg)';
      }
      render(elapsed);
      if (!hovering && !focused) {
        delay += delta;
        if (delay >= 5600) turn(1, false);
      }
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    lastFrame = 0;
    scene.classList.toggle('is-paused', paused);
    toggle.title = paused ? 'Play motion' : 'Pause motion';
    toggle.setAttribute('aria-label',toggle.title);
    if (visible && !paused && !document.hidden && !dialog.open) frame = requestAnimationFrame(tick);
    else {
      active.forEach(a => a.finish());
      targetX = targetY = leanX = leanY = 0;
      model.style.transform = '';
    }
  }
  controls.hidden = false;
  toggle.addEventListener('click', () => { paused = !paused; sync(); });
  controls.querySelectorAll('[data-step]').forEach(b => {
    b.title = b.getAttribute('aria-label');
    b.addEventListener('click', () => turn(Number(b.dataset.step), true));
  });
  for (const card of cards) {
    card.addEventListener('pointerenter', e => { if(e.pointerType !== 'touch') hovering = true; });
    card.addEventListener('pointerleave', () => { hovering = false; delay = 0; });
    card.addEventListener('focus', () => { focused = true; });
    card.addEventListener('blur', () => { focused = false; delay = 0; });
  }
  scene.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const onCard = event.target.closest('.orbit-card');
    event.preventDefault();
    turn(event.key === 'ArrowRight' ? 1 : -1, true);
    if (onCard && mobile.matches) cards[position].focus({preventScroll:true});
  });
  let touch, dragged = false;
  scene.addEventListener('pointerdown', e => {
    dragged = false;
    if (e.pointerType === 'touch' && e.isPrimary) touch = [e.clientX,e.clientY];
  });
  scene.addEventListener('pointercancel', () => { touch = null; });
  scene.addEventListener('pointerup', e => {
    if (!touch) return;
    const dx = e.clientX - touch[0], dy = e.clientY - touch[1];
    touch = null;
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
      dragged = true; turn(dx < 0 ? 1 : -1, true);
    }
  });
  scene.addEventListener('click', e => {
    if (dragged && e.detail) { e.preventDefault(); e.stopPropagation(); dragged = false; }
  }, true);
  mobile.addEventListener('change', () => { hovering = false; place(); resize(); });
  reduced.addEventListener('change', () => { paused = reduced.matches; sync(); });
  new ResizeObserver(resize).observe(model);
  new MutationObserver(() => render(elapsed)).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(scene);
  document.addEventListener('visibilitychange', sync);
  place();
  resize();
  sync();

  watch.addEventListener('click', e => {
    if (!dialog.showModal || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    dialog.showModal();
    sync();
    video.play().catch(() => {}); // Native controls stay available if autoplay is blocked.
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if(e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { video.pause(); sync(); watch.focus({preventScroll:true}); });

  const nav = document.querySelector('.pathways');
  const tabs = [...nav.querySelectorAll('a')];
  const sections = tabs.map(a => document.querySelector(a.hash));
  const rail = document.querySelector('.portfolio-scroll-nav');
  const shifts = [...document.querySelectorAll('.nav-shift')];
  function updateShifts() {
    shifts[0].hidden = nav.scrollLeft <= 1;
    shifts[1].hidden = nav.scrollWidth - nav.clientWidth - nav.scrollLeft <= 1;
  }
  function measureShortcuts() {
    nav.parentElement.classList.remove('has-overflow');
    nav.parentElement.classList.toggle('has-overflow',nav.scrollWidth > nav.clientWidth + 1);
    updateShifts();
  }
  shifts.forEach(button => button.addEventListener('click', () => {
    nav.scrollBy({left: Number(button.dataset.scrollBy) * Math.max(150,nav.clientWidth - 110),
      behavior: reduced.matches ? 'instant' : 'smooth'});
  }));
  nav.addEventListener('scroll',updateShifts,{passive:true});
  new ResizeObserver(measureShortcuts).observe(nav);
  document.fonts.ready.then(measureShortcuts);
  let selected = null, pending = false;
  function highlight() {
    pending = false;
    const top = nav.getBoundingClientRect().bottom + 40;
    rail.classList.toggle('in-catalog', scene.getBoundingClientRect().bottom < 80);
    const i = sections.findIndex(section => {
      const rect = section.getBoundingClientRect();
      return !section.hidden && rect.top <= top && rect.bottom >= top - 64;
    });
    const current = tabs[i];
    if (selected === current) return;
    selected?.removeAttribute('aria-current');
    selected = current;
    if (!current) return;
    current.setAttribute('aria-current','location');
    const link = current.getBoundingClientRect(), edge = nav.getBoundingClientRect();
    if (link.left < edge.left + 36 || link.right > edge.right - 36)
      nav.scrollBy({left:link.left + link.width/2 - edge.left - edge.width/2, behavior:reduced.matches?'instant':'smooth'});
  }
  function queue() {
    if (!pending) { pending = true; requestAnimationFrame(highlight); }
  }
  window.addEventListener('scroll',queue,{passive:true});
  window.addEventListener('resize',queue);
  document.getElementById('product-search').addEventListener('input',queue);
  highlight();
})();

