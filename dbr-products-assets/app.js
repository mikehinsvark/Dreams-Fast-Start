
    // Agent-ID personalization — scoped to referral links on this page only.
    (function () {
      const DEFAULT_AGENT_ID = 'AA0233';
      const STORAGE_KEY = 'dbr-products-agent-id';
      const form = document.getElementById('agentIdForm');
      const input = document.getElementById('agentIdInput');
      const status = document.getElementById('agentIdStatus');
      const clearButton = document.getElementById('agentIdClear');
      if (!form || !input || !status || !clearButton) return;

      const referralLinks = Array.from(document.querySelectorAll('a[href*="refid="], a[data-agent-referral]')).filter((link) => {
        try {
          return link.hasAttribute('data-agent-referral') || new URL(link.href, window.location.href).searchParams.get('refid') === DEFAULT_AGENT_ID;
        } catch (_) {
          return false;
        }
      });

      referralLinks.forEach((link) => {
        link.dataset.referralOriginal = link.getAttribute('href');
      });

      function normalizeAgentId(value) {
        const compact = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (/^\d{4}$/.test(compact)) return 'AA' + compact;
        if (/^AA\d{4}$/.test(compact)) return compact;
        return null;
      }

      function applyAgentId(agentId) {
        referralLinks.forEach((link) => {
          const url = new URL(link.dataset.referralOriginal, window.location.href);
          const referralType = link.getAttribute('data-agent-referral');

          if (referralType === 'path') {
            // Always start from the captured source URL so repeated changes do not compound.
            url.pathname = url.pathname.replace(/\/AA0233\/?$/, '/' + agentId);
            url.searchParams.delete('refid');
          } else if (referralType === 'query') {
            // Explicit query links always carry an ID, including the default representative.
            url.searchParams.set('refid', agentId);
          // Keep the supplied GOALL base URL for the default rep; add saved IDs for replication.
          } else if (link.hasAttribute('data-agent-referral') && agentId === DEFAULT_AGENT_ID && !url.searchParams.has('refid')) {
            url.searchParams.delete('refid');
          } else {
            url.searchParams.set('refid', agentId);
          }
          link.href = url.toString();
        });
      }

      function setStatus(message, isError) {
        status.textContent = message;
        status.classList.toggle('is-error', Boolean(isError));
      }

      function syncPageAgentId(agentId) {
        const url = new URL(window.location.href);
        if (agentId) url.searchParams.set('refid', agentId);
        else url.searchParams.delete('refid');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }

      function useDefaultAgentId(message) {
        applyAgentId(DEFAULT_AGENT_ID);
        input.value = '';
        setStatus(message || `Using the default ${DEFAULT_AGENT_ID} link on ${referralLinks.length} personal links.`);
      }

      let savedId = null;
      try {
        savedId = normalizeAgentId(localStorage.getItem(STORAGE_KEY));
      } catch (_) {}

      // A shared rep link takes priority over a previously saved local preference.
      const sharedId = normalizeAgentId(new URL(window.location.href).searchParams.get('refid'));
      if (sharedId) {
        input.value = sharedId;
        applyAgentId(sharedId);
        setStatus(`${referralLinks.length} personal links are ready with ${sharedId}. Save ID to remember it on this device.`);
      } else if (savedId) {
        input.value = savedId;
        applyAgentId(savedId);
        setStatus(`${referralLinks.length} personal links are ready with ${savedId}.`);
      } else {
        useDefaultAgentId();
      }

      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const agentId = normalizeAgentId(input.value);
        if (!agentId) {
          setStatus('Enter a valid ID: AA followed by four digits, or just four digits.', true);
          input.focus();
          return;
        }
        try {
          localStorage.setItem(STORAGE_KEY, agentId);
        } catch (_) {}
        input.value = agentId;
        applyAgentId(agentId);
        syncPageAgentId(agentId);
        setStatus(`Saved ${agentId}. ${referralLinks.length} personal links now use your code.`);
      });

      clearButton.addEventListener('click', () => {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (_) {}
        syncPageAgentId(null);
        useDefaultAgentId(`Saved ID cleared. Using the default ${DEFAULT_AGENT_ID} link on ${referralLinks.length} personal links.`);
      });
    })();

    // Scroll-to-top toggle
    const btn = document.getElementById('scrollTopBtn');
    window.addEventListener('scroll', () => {
      if (window.scrollY > 400) {
        btn.classList.add('visible');
      } else {
        btn.classList.remove('visible');
      }
    }, { passive: true });
    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  
// Search the static collection; section links restore all products before navigating.
(() => {
 const input=document.getElementById('product-search');
 const cards=[...document.querySelectorAll('.card')];
 const searchText=cards.map(card=>card.textContent.toLowerCase());
 const sections=[...document.querySelectorAll('.product-section')];
 document.querySelector('.search-tools').hidden=false;
 function filter(){
  const words=input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let count=0;
  cards.forEach((card,i)=>{card.hidden=!words.every(word=>searchText[i].includes(word));if(!card.hidden) count++;});
  sections.forEach(section=>{const n=section.querySelectorAll('.card:not([hidden])').length;section.hidden=n===0;section.querySelector('.section-count').textContent=n+' resource'+(n===1?'':'s');});
  document.getElementById('empty').hidden=count!==0;
  document.getElementById('search-status').textContent=words.length?`${count} of ${cards.length} resources found`:`${cards.length} resources across ${sections.length} pathways`;
 }
 input.addEventListener('input',filter);
 document.getElementById('clear-search').addEventListener('click',()=>{input.value='';filter();input.focus();});
 document.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>{input.value='';filter();}));
})();

// One button per replicated product, even when the poster is a second link.
(() => {
  const status = document.getElementById('copy-status');
  const dialog = document.getElementById('copy-manually');
  const field = dialog.querySelector('input');
  document.querySelectorAll('.card-link[data-referral-original], .card-link[data-cloudwrx-link]').forEach(link => {
    const card = link.closest('.card');
    const title = card.querySelector('.card-title').textContent.trim();
    let button = card.querySelector('[data-cloudwrx-copy]');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      card.querySelector('.card-meta').append(button);
    }
    button.classList.add('copy-link');
    button.setAttribute('aria-label', 'Copy Link for ' + title);
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="symbol">
      <g><rect x="8" y="3" width="8" height="4" rx="1.5"/>
      <path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 12h8M8 16h6"/></g>
      <path d="m4 12 5 5L20 6"/></svg><span>Copy Link</span>`;
    const label = button.querySelector('span');
    let reset;
    button.addEventListener('click', async () => {
      // Use the current destination, including any saved, shared or cleared code.
      const url = link.href;
      clearTimeout(reset);
      button.classList.remove('is-copied');
      label.textContent = 'Copy Link';
      status.textContent = '';
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        if (!dialog.showModal) {
          window.prompt('Copy this link', url);
          return;
        }
        field.value = url;
        dialog.showModal();
        field.select();
        return;
      }
      button.classList.add('is-copied');
      label.textContent = 'Copied!';
      status.textContent = title + ' link copied.';
      reset = setTimeout(() => {
        label.textContent = 'Copy Link';
        button.classList.remove('is-copied');
      }, 2000);
    });
  });
})();
