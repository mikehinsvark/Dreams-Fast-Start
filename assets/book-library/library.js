(() => {
  'use strict';
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const storage = { get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }, set(key, value) { try { localStorage.setItem(key, value); } catch (_) {} } };
  function setTheme(theme) {
    root.dataset.theme = theme;
    document.querySelectorAll('[data-set-theme]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.setTheme === theme)));
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = theme === 'light' ? '#f6f8fa' : '#071320';
    storage.set('dbr-library-theme', theme);
  }
  setTheme(root.dataset.theme || 'dark');
  document.querySelectorAll('[data-set-theme]').forEach(button => button.addEventListener('click', () => setTheme(button.dataset.setTheme)));

  const carousel = document.querySelector('.cover-carousel');
  const slides = Array.from(document.querySelectorAll('.cover-slide'));
  const dots = Array.from(document.querySelectorAll('[data-carousel-dot]'));
  const title = document.getElementById('featuredBook');
  const author = document.getElementById('featuredAuthor');
  const count = document.getElementById('coverCount');
  const live = document.getElementById('carouselStatus');
  const autoButton = document.getElementById('carouselAuto');
  const autoText = document.getElementById('autoText');
  let current = 0;
  let autoplay = !reducedMotion.matches;
  let hovered = false;
  let focused = false;
  let timer = null;
  let touchStart = null;
  function renderCarousel(index, announce = false) {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      let offset = (i - current + slides.length) % slides.length;
      if (offset > slides.length / 2) offset -= slides.length;
      const distance = Math.abs(offset);
      const visible = distance <= 2;
      slide.style.setProperty('--offset', offset);
      slide.style.setProperty('--scale', distance === 0 ? '1.04' : distance === 1 ? '.88' : '.72');
      slide.style.setProperty('--rotate', offset === 0 ? '0deg' : offset < 0 ? '25deg' : '-25deg');
      slide.style.setProperty('--depth', 10 - distance);
      slide.style.setProperty('--opacity', visible ? distance === 0 ? '1' : distance === 1 ? '.8' : '.46' : '0');
      slide.style.setProperty('--visibility', visible ? 'visible' : 'hidden');
      slide.setAttribute('aria-current', String(i === current));
      slide.setAttribute('aria-hidden', String(!visible));
      slide.tabIndex = visible ? 0 : -1;
    });
    dots.forEach((dot, i) => dot.setAttribute('aria-current', String(i === current)));
    title.textContent = slides[current].dataset.title;
    title.href = '#' + slides[current].dataset.book;
    author.textContent = slides[current].dataset.author;
    count.textContent = String(current + 1).padStart(2, '0') + ' / ' + String(slides.length).padStart(2, '0');
    if (announce) live.textContent = slides[current].dataset.title + ', by ' + slides[current].dataset.author + '. Cover ' + (current + 1) + ' of ' + slides.length + '.';
  }
  function resetTimer() {
    clearInterval(timer);
    timer = null;
    if (autoplay && !hovered && !focused && !document.hidden && !reducedMotion.matches) timer = setInterval(() => renderCarousel(current + 1), 4800);
    autoButton.setAttribute('aria-pressed', String(autoplay));
    autoButton.setAttribute('aria-label', autoplay ? 'Pause automatic cover rotation' : 'Start automatic cover rotation');
    autoText.textContent = autoplay ? 'Pause' : 'Auto-play';
  }
  function move(index) { renderCarousel(index, true); resetTimer(); }
  document.getElementById('carouselPrev').addEventListener('click', () => move(current - 1));
  document.getElementById('carouselNext').addEventListener('click', () => move(current + 1));
  dots.forEach((dot, i) => dot.addEventListener('click', () => move(i)));
  slides.forEach((slide, i) => slide.addEventListener('click', () => {
    if (i === current) location.hash = slide.dataset.book;
    else move(i);
  }));
  autoButton.addEventListener('click', () => { autoplay = !autoplay; resetTimer(); });
  carousel.addEventListener('mouseenter', () => { hovered = true; resetTimer(); });
  carousel.addEventListener('mouseleave', () => { hovered = false; resetTimer(); });
  carousel.addEventListener('focusin', () => { focused = true; resetTimer(); });
  carousel.addEventListener('focusout', event => { if (!carousel.contains(event.relatedTarget)) { focused = false; resetTimer(); } });
  carousel.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      move(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  const stage = document.querySelector('.cover-stage');
  stage.addEventListener('touchstart', event => { touchStart = { x: event.changedTouches[0].clientX, y: event.changedTouches[0].clientY }; }, { passive: true });
  stage.addEventListener('touchend', event => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.x;
    const dy = event.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)) move(current + (dx < 0 ? 1 : -1));
    touchStart = null;
  }, { passive: true });
  document.addEventListener('visibilitychange', resetTimer);
  reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) autoplay = false; resetTimer(); });
  renderCarousel(0);
  resetTimer();

  const cards = Array.from(document.querySelectorAll('.book-card'));
  const search = document.getElementById('bookSearch');
  const filters = Array.from(document.querySelectorAll('[data-filter]'));
  const grid = document.querySelector('.book-grid');
  let filter = 'all';
  function filterBooks() {
    const query = search.value.trim().toLowerCase();
    let visible = 0;
    cards.forEach(card => {
      const matches = (!query || card.textContent.toLowerCase().includes(query)) && (filter === 'all' || card.dataset.category === filter);
      card.hidden = !matches;
      if (matches) visible++;
    });
    grid.classList.toggle('is-filtered', !!query || filter !== 'all');
    document.getElementById('bookResults').textContent = visible + (visible === 1 ? ' summary' : ' summaries');
    document.getElementById('noBooks').hidden = visible > 0;
  }
  search.addEventListener('input', filterBooks);
  filters.forEach(button => button.addEventListener('click', () => {
    filter = button.dataset.filter;
    filters.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    filterBooks();
  }));
  function handleDeepLink() {
    const id = decodeURIComponent(location.hash.slice(1));
    const target = document.getElementById(id);
    if (target && target.classList.contains('book-card')) {
      if (target.hidden) {
        filter = 'all'; search.value = '';
        filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === 'all')));
        filterBooks();
      }
      const details = target.querySelector('details');
      if (details) details.open = true;
      requestAnimationFrame(() => target.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' }));
    }
  }
  window.addEventListener('hashchange', handleDeepLink);
  if (location.hash) setTimeout(handleDeepLink, 120);

  document.querySelectorAll('.video-launch').forEach(button => button.addEventListener('click', () => {
    const frame = document.createElement('iframe');
    const src = new URL(button.dataset.videoSrc);
    src.searchParams.set('autoplay', '1');
    frame.src = src.href;
    frame.title = button.dataset.videoTitle;
    frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    button.replaceWith(frame);
    frame.focus();
  }));
  let toastTimer;
  document.querySelectorAll('.copy-link').forEach(button => button.addEventListener('click', async () => {
    const url = 'https://dreamsfaststart.com/vf-video-book-summaries.html#' + button.dataset.copy;
    const toast = document.getElementById('toast');
    try {
      await navigator.clipboard.writeText(url);
      toast.textContent = 'Book link copied — ready to share.';
    } catch (_) {
      toast.textContent = 'Direct link: #' + button.dataset.copy;
      history.replaceState(null, '', '#' + button.dataset.copy);
    }
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
  }));
  const links = Array.from(document.querySelectorAll('.section-nav a'));
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) links.forEach(link => link.classList.toggle('active', link.hash === '#' + entry.target.id));
      });
    }, { rootMargin: '-130px 0px -60% 0px', threshold: 0 });
    document.querySelectorAll('section.collection').forEach(section => observer.observe(section));
  }
  document.getElementById('scrollUp').addEventListener('click', () => window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' }));
  document.getElementById('scrollDown').addEventListener('click', () => {
    const next = Array.from(document.querySelectorAll('section.collection, .playlist-card, .dbr-footer')).find(section => section.getBoundingClientRect().top > 145);
    if (next) next.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
  });
})();
