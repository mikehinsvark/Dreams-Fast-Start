// Keep the original resource catalogue as the single source of content.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const search = byId('search'), grid = byId('resource-grid');
  const reset = byId('reset'), results = byId('results-status');
  const filters = [...document.querySelectorAll('#filters button')];
  const labels = {all: 'All pathways', start: 'Start here'};
  filters.forEach(button => { labels[button.dataset.filter] = button.textContent.trim(); });

  // These resources also belong to their original business, AI and training paths.
  const partners = new Set(['dreamsvantage.com', 'strategicpartners.pro',
    'tariffrefunds.vip/partner', 'cloudwrxai.com/training', 'dreamsaidata.com']);
  function pathways(resource) {
    const url = new URL(resource.url, location.href);
    const id = url.host.replace(/^www\./,'') + url.pathname.replace(/\/$/, '');
    const keys = [resource.category];
    if (partners.has(id)) keys.push('partners');
    return keys;
  }
  let selected = 'all', resources;
  const escape = s => String(s).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function card(r) {
    const shown = selected === 'partners' ? selected : r.category;
    return `<a class="resource" data-path="${escape(shown)}" href="${escape(r.url)}" target="_blank" rel="noopener">
      <div class="image-wrap"><img src="${escape(r.image)}" alt="" loading="lazy" decoding="async"></div>
      <div class="resource-body">
        <div class="meta"><span class="tag"><span class="resource-number">${r.number}</span> ${escape(labels[shown] || shown)}</span>
        ${r.featuredLabel ? `<span class="new-resource-badge">${escape(r.featuredLabel)}</span>` : ''}</div>
        <h3>${escape(r.title)}</h3><p>${escape(r.description)}</p>
        <span class="visit">Explore resource <span aria-hidden="true">↗</span></span>
      </div></a>`;
  }
  function render() {
    const term = search.value.trim().toLowerCase();
    filters.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === selected)));
    reset.hidden = selected === 'all' && !term;
    if (!resources) return;
    const rows = resources.filter(r => (selected === 'all' || r.keys.includes(selected)) && (!term || r.text.includes(term)));
    results.textContent = `${rows.length} ${rows.length === 1 ? 'resource' : 'resources'} · ${labels[selected]}`;
    byId('empty').hidden = rows.length > 0;
    grid.innerHTML = rows.map(card).join('');
  }
  function choose(key, scroll) {
    selected = key;
    if (scroll || key === 'all') search.value = '';
    render();
    if (scroll) {
      byId('collection-title').focus({preventScroll:true});
      byId('resources').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }
  }
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', e => {
    if (button.matches('a') && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    const key = button.dataset.filter;
    const isPill = !!button.closest('#filters');
    if (button.matches('a')) {
      e.preventDefault();
      if (location.hash !== '#resources') history.pushState(null, '', '#resources');
    }
    const jump = !isPill || byId('resources').getBoundingClientRect().top > 185;
    if (!jump && selected === key) { selected = 'all'; render(); }
    else choose(key, jump);
  }));
  [reset, byId('empty-reset')].forEach(b => b.addEventListener('click', () => {
    choose('all', false); search.focus({preventScroll:true});
  }));
  search.addEventListener('input', render);
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|TEXTAREA/.test(e.target.tagName)) {
      e.preventDefault(); search.focus();
    }
  });
  grid.addEventListener('error', e => {
    if (e.target.matches('img')) e.target.parentElement.hidden = true;
  }, true);
  async function load() {
    results.textContent = 'Loading resources…';
    try {
      const response = await fetch('/portfolio-assets/resources.json?v=portfolio-52-20261223');
      if (!response.ok) throw new Error('Catalogue unavailable');
      resources = (await response.json()).map((r,index) => {
        const keys = pathways(r);
        return {...r, number:String(index+1).padStart(2,"0"), keys, text: [r.title, r.description, r.featuredLabel, ...keys.map(k => labels[k])].join(' ').toLowerCase()};
      });
      byId('resource-count').textContent = resources.length;
      render();
    } catch {
      results.textContent = 'The collection could not load. ';
      const retry = document.createElement('button');
      retry.textContent = 'Try again'; retry.addEventListener('click', load);
      results.append(retry);
    }
  }
  load();
})();
