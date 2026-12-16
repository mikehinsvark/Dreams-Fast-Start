/* Dreams Resource Hub — editable, dependency-free browser behavior.
 * Load resources.js before this file, using ordinary deferred script tags.
 * No server, fetch, modules, framework, or build step is required.
 */
(function () {
  "use strict";

  // Capture currentScript now: it is null inside later event callbacks.
  const siteRoot = new URL("./", document.currentScript.src);
  const STORAGE_KEY = "dbr-products-agent-id";
  const ORIGINAL_FEATURED_IDS = [10, 1, 6, 3, 4, 5];
  const HISTORY_KEY = "dreamsHub";
  const ROTATION_MS = 6000;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const SECTIONS = [
    { id: "top", label: "Top" },
    { id: "personalize-links", label: "Personalize your links" },
    { id: "category-launchpad", label: "Categories" },
    { id: "featured", label: "Featured resources" },
    { id: "resources", label: "Resource collection" },
    { id: "your-path", label: "Find your path" },
    { id: "hub-footer", label: "Footer" },
  ];

  function normalizeAgentId(value) {
    if (typeof value !== "string") return null;
    const trimmed = value.trim().toUpperCase();
    if (/^\d{4}$/.test(trimmed)) return "AA" + trimmed;
    return /^AA\d{4}$/.test(trimmed) ? trimmed : null;
  }

  // These URL rules are a manual vanilla-JS port of lib/referrals.ts.
  // Do not broaden the host/path allowlist or repair malformed external URLs.
  function parseWebUrl(value) {
    if (
      typeof value !== "string" ||
      !/^https?:\/\//i.test(value) ||
      /\\|\s|[\u0000-\u001f\u007f]/.test(value)
    )
      return null;
    try {
      const url = new URL(value);
      const match = value.match(/^https?:\/\/[^/?#]+([^?#]*)/i);
      const rawPath = match ? match[1] : "";
      if (
        rawPath !== url.pathname &&
        !(rawPath === "" && url.pathname === "/")
      ) {
        return null;
      }
      return url.username || url.password || url.port ? null : url;
    } catch (error) {
      return null;
    }
  }

  function referralKind(original) {
    const url = parseWebUrl(original);
    if (!url) return null;
    const queryAllowed =
      (url.hostname === "renewalsforlife.info" && url.pathname === "/") ||
      (url.hostname === "showmethemoney.pro" && url.pathname === "/dreams/") ||
      (url.hostname === "dreams.tax" && url.pathname === "/randd/") ||
      (url.hostname === "trumark.health" && url.pathname === "/calculator/") ||
      (url.hostname === "dreamsfaststart.com" &&
        url.pathname === "/dbrproducts") ||
      (url.hostname === "dreamsscores.com" && url.pathname === "/") ||
      (url.hostname === "dreamsresources.com" && url.pathname === "/join/");
    if (queryAllowed) return "query";
    // The site root is the Freedom Clock. Only the Income Builder uses an ID path.
    if (url.hostname === "renewalsforlifestyle.com" && url.pathname === "/AA0000/")
      return "path";
    return null;
  }

  // Preserve every unrelated query byte and the hash. Decode only field names.
  // Also collapse duplicate instances of the field being changed.
  function replaceQueryField(original, field, value) {
    const hashIndex = original.indexOf("#");
    const hash = hashIndex < 0 ? "" : original.slice(hashIndex);
    const beforeHash = hashIndex < 0 ? original : original.slice(0, hashIndex);
    const queryIndex = beforeHash.indexOf("?");
    const base = queryIndex < 0 ? beforeHash : beforeHash.slice(0, queryIndex);
    const query = queryIndex < 0 ? "" : beforeHash.slice(queryIndex + 1);
    let replaced = false;
    const parts = queryIndex < 0 || query === "" ? [] : query.split("&");
    const nextParts = [];
    parts.forEach(function (part) {
      const separator = part.indexOf("=");
      const key = separator < 0 ? part : part.slice(0, separator);
      let decodedKey;
      try {
        decodedKey = decodeURIComponent(key.replace(/\+/g, " "));
      } catch (error) {
        nextParts.push(part);
        return;
      }
      if (decodedKey !== field) {
        nextParts.push(part);
      } else if (value !== null && !replaced) {
        replaced = true;
        nextParts.push(key + "=" + encodeURIComponent(value));
      }
    });
    if (value !== null && !replaced)
      nextParts.push(field + "=" + encodeURIComponent(value));
    const nextQuery = nextParts.join("&");
    const keepEmptyQuery = queryIndex >= 0 && query === "" && value === null;
    return base + (nextQuery || keepEmptyQuery ? "?" + nextQuery : "") + hash;
  }

  function replaceReferralQuery(original, agentId) {
    return replaceQueryField(original, "refid", agentId);
  }

  function personalizeReferralUrl(original, agentId) {
    const normalized = normalizeAgentId(agentId);
    if (!normalized) return original;
    const kind = referralKind(original);
    if (kind === "query") return replaceReferralQuery(original, normalized);
    if (kind === "path") {
      const authority = original.match(/^https?:\/\/[^/?#]+/i);
      if (!authority) return original;
      const suffixIndex = original.search(/[?#]/);
      const suffix = suffixIndex < 0 ? "" : original.slice(suffixIndex);
      return authority[0] + "/" + normalized + "/" + suffix;
    }
    return original;
  }

  function readAgentStorage() {
    try {
      return {
        agentId: normalizeAgentId(window.localStorage.getItem(STORAGE_KEY)),
        available: true,
      };
    } catch (error) {
      return { agentId: null, available: false };
    }
  }

  function writeAgentStorage(agentId) {
    try {
      window.localStorage.setItem(STORAGE_KEY, agentId);
      return true;
    } catch (error) {
      return false;
    }
  }

  function clearAgentStorage() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      return true;
    } catch (error) {
      return false;
    }
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }

  function setText(container, selector, text) {
    const node = container.querySelector(selector);
    if (node) node.textContent = text == null ? "" : String(text);
  }

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  // Retain existing icons while replacing the label around them.
  function setIconLabel(node, text) {
    if (!node) return;
    Array.from(node.childNodes).forEach(function (child) {
      if (child.nodeType !== 1) child.remove();
    });
    node.insertBefore(document.createTextNode(text + " "), node.firstChild);
  }

  // Only fixed SVG geometry is created; editable copy never becomes HTML.
  function controlIcon(kind, size) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size || 16));
    svg.setAttribute("height", String(size || 16));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const paths = {
      copy: [
        "M10 3h4a2 2 0 0 1 2 2v2H8V5a2 2 0 0 1 2-2Z",
        "M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 12h8M8 16h6",
      ],
      check: ["m4 12 5 5L20 6"],
      play: ["m9 5 12 7-12 7V5Z"],
      pause: ["M8 5v14", "M16 5v14"],
      menu: ["M4 6h16", "M4 12h16", "M4 18h16"],
      close: ["m6 6 12 12", "M18 6 6 18"],
    };
    (paths[kind] || paths.close).forEach(function (geometry) {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", geometry);
      svg.appendChild(path);
    });
    return svg;
  }

  // Relative editable resource/image URLs are relative to the kit root, not
  // the category page. Reject executable URL protocols even in edited data.
  function safeLinkUrl(original) {
    if (typeof original !== "string") return "#";
    try {
      const parsed = new URL(original, siteRoot);
      if (!["http:", "https:", "file:"].includes(parsed.protocol)) return "#";
      return /^https?:\/\//i.test(original) ? original : parsed.href;
    } catch (error) {
      return "#";
    }
  }

  function thumbnail(resource) {
    const custom = resource.thumbnail || resource.image;
    return safeLinkUrl(
      custom || "assets/thumbnails/resource-" + pad(resource.id) + ".webp?v=20261215",
    );
  }

  function scrollBehavior() {
    // instant overrides a global CSS scroll-behavior: smooth declaration.
    return motion.matches ? "instant" : "smooth";
  }

  function listenForMediaChange(media, callback) {
    if (media.addEventListener) media.addEventListener("change", callback);
    else if (media.addListener) media.addListener(callback);
  }

  function init() {
    const data = window.DREAMS_HUB;
    if (
      !data ||
      !Array.isArray(data.resources) ||
      !Array.isArray(data.categories)
    ) {
      console.warn(
        "Dreams Hub: load resources.js before app.js. Static links remain available.",
      );
      return;
    }
    const resources = data.resources;
    const categories = data.categories;
    const supportedCount = resources.filter(resource => referralKind(resource.url)).length;
    const byId = new Map(
      resources.map(function (resource) {
        return [Number(resource.id), resource];
      }),
    );
    const categoryById = new Map(
      categories.map(function (category) {
        return [category.id, category];
      }),
    );
    const library = document.querySelector(".library");
    const grid = library && library.querySelector(".resource-grid");
    const templateNode = document.querySelector("article.resource-card");
    const cardTemplate = templateNode && templateNode.cloneNode(true);
    const searchInput = document.querySelector(
      '.search-box input[type="search"]',
    );
    const panel = document.querySelector(".referral-panel");
    const input = panel && panel.querySelector(".referral-input");
    const form = panel && panel.querySelector(".referral-form");
    const status = panel && panel.querySelector(".referral-status");
    const copyStatus = panel && panel.querySelector(".referral-copy-status");
    const clearButton = panel && panel.querySelector(".referral-secondary:not(.hub-copy)");
    const hubCopyButton = panel && panel.querySelector(".hub-copy");
    const originalLinks = new Map();
    const cards = new Map();
    let category = categoryById.has(document.body.dataset.category)
      ? document.body.dataset.category
      : "all";
    let query = "";
    let agentId = null;
    let source = "original";
    let sharedOverride = false;
    let notice = "";
    let historyNotice = "";
    let sessionOverride = false;
    let scheduleRail = function () {};
    let updateFeaturedLink = function () {};

    const live = element("p", "sr-only");
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");
    document.body.appendChild(live);

    function announce(message) {
      live.textContent = "";
      window.setTimeout(function () {
        live.textContent = message;
      }, 0);
    }

    function isCategory(value) {
      return value === "all" || categoryById.has(value);
    }

    function categoryFromUrl(url, fallback) {
      const queryCategory = url.searchParams.get("category");
      if (isCategory(queryCategory)) return queryCategory;
      if (url.pathname.indexOf(siteRoot.pathname) === 0) {
        const relative = url.pathname.slice(siteRoot.pathname.length);
        const match = relative.match(
          /^resources\/([^/]+)(?:\/(?:index\.html)?)?$/,
        );
        if (match && categoryById.has(match[1])) return match[1];
        if (relative === "" || relative === "index.html") return "all";
      }
      return fallback || "all";
    }

    function historySnapshot() {
      return {
        category: category,
        query: query,
        agentId: agentId,
        source: source,
        sharedOverride: sharedOverride,
        sessionOverride: sessionOverride,
      };
    }

    function mergedHistoryState() {
      const previous = window.history.state;
      const next =
        previous && typeof previous === "object" && !Array.isArray(previous)
          ? Object.assign({}, previous)
          : {};
      next[HISTORY_KEY] = historySnapshot();
      return next;
    }

    function writeHistory(method, nextUrl) {
      try {
        window.history[method](mergedHistoryState(), "", nextUrl);
        historyNotice = "";
        return true;
      } catch (error) {
        return false;
      }
    }

    // Some browsers restrict file:// pushState to the current file. Fall back
    // to ?category=... on that index.html while filtering without a reload.
    function writeCategoryHistory(nextUrl, hash) {
      if (writeHistory("pushState", nextUrl)) return;
      // Keep an explicit "all" on a category file, so a refresh cannot infer
      // the old category from that file's physical pathname.
      let fallback = replaceQueryField(
        window.location.href,
        "category",
        category,
      );
      fallback = replaceQueryField(fallback, "q", query ? query : null);
      fallback = replaceReferralQuery(fallback, agentId);
      const url = new URL(fallback);
      url.hash = hash || "resources";
      if (!writeHistory("pushState", url.href)) {
        historyNotice =
          "Browser history is unavailable; filters still work on this page.";
        announce(historyNotice);
      }
    }

    function categoryUrl(nextCategory, hash) {
      const file = siteRoot.protocol === "file:";
      const path =
        nextCategory === "all"
          ? file
            ? "index.html"
            : "./"
          : "resources/" + nextCategory + "/" + (file ? "index.html" : "");
      const url = new URL(path, siteRoot);
      // Keep tracking/other query bytes, and keep the search across categories.
      url.search = window.location.search;
      url.hash = hash === undefined ? "resources" : hash;
      let result = replaceQueryField(url.href, "category", null);
      result = replaceQueryField(result, "q", query ? query : null);
      return replaceReferralQuery(result, agentId);
    }

    function hubShareUrl(resource) {
      // Always share this kit's root, never a fixed production domain or a
      // category route. file:// recipients need the same local kit location.
      const hub = new URL(
        siteRoot.protocol === "file:" ? "index.html" : "./",
        siteRoot,
      );
      if (agentId) hub.searchParams.set("refid", agentId);
      if (resource) hub.hash = "resource-" + resource.slug;
      return hub.href;
    }

    function loadLocationState(useSnapshot) {
      const url = new URL(window.location.href);
      const stored = readAgentStorage();
      const shared = normalizeAgentId(url.searchParams.get("refid"));
      const state =
        useSnapshot &&
        window.history.state &&
        window.history.state[HISTORY_KEY];
      category =
        state && isCategory(state.category)
          ? state.category
          : categoryFromUrl(url, category);
      query = url.searchParams.get("q") || "";
      if (
        state &&
        typeof state.query === "string" &&
        !url.searchParams.has("q")
      ) {
        query = state.query;
      }
      // Own entries retain whether an ID was explicitly saved/cleared. New
      // shared URLs take priority, but are NEVER automatically written to storage.
      if (state && normalizeAgentId(state.agentId) === shared) {
        agentId = shared;
        source = ["original", "shared", "saved", "session"].includes(
          state.source,
        )
          ? state.source
          : "original";
        sharedOverride = Boolean(state.sharedOverride);
        sessionOverride = Boolean(state.sessionOverride);
      } else {
        agentId = shared || stored.agentId;
        source = shared ? "shared" : stored.agentId ? "saved" : "original";
        sharedOverride = Boolean(shared);
        sessionOverride = false;
      }
      notice = "";
      if (searchInput) searchInput.value = query;
    }

    function rememberLink(link, original) {
      if (!link) return;
      originalLinks.set(link, original);
      link.setAttribute(
        "href",
        safeLinkUrl(personalizeReferralUrl(original, agentId)),
      );
    }

    document.querySelectorAll("a[href]").forEach(function (link) {
      const original = link.getAttribute("href");
      if (/^https?:\/\//i.test(original)) rememberLink(link, original);
    });

    function refreshOutgoingLinks() {
      originalLinks.forEach(function (original, link) {
        link.setAttribute(
          "href",
          safeLinkUrl(personalizeReferralUrl(original, agentId)),
        );
      });
      cards.forEach(function (card, id) {
        updateCardReferral(card, byId.get(id));
      });
      updateFeaturedLink();
      refreshRouteLinks();
    }

    function addCategoryLink(link, id) {
      if (!isCategory(id)) return;
      link.dataset.hubCategory = id;
    }

    document
      .querySelectorAll(".category-filters a")
      .forEach(function (link, index) {
        const id =
          link.dataset.category ||
          (index === 0
            ? "all"
            : categories[index - 1] && categories[index - 1].id);
        addCategoryLink(link, id);
        if (id === "all") {
          setIconLabel(link, "All resources");
          setText(link, "span", resources.length);
        } else {
          const item = categoryById.get(id);
          if (item) setIconLabel(link, item.short);
        }
      });
    document
      .querySelectorAll(".launchpad-card")
      .forEach(function (link, index) {
        const id =
          link.dataset.category || (categories[index] && categories[index].id);
        addCategoryLink(link, id);
        const item = categoryById.get(id);
        if (item) {
          setText(link, "span", item.short);
          link.style.setProperty("--accent-color", item.color);
        }
      });
    document.querySelectorAll(".footer-main a[href]").forEach(function (link) {
      const match = link.getAttribute("href").match(/resources\/([^/?#]+)/);
      if (match && categoryById.has(match[1])) {
        addCategoryLink(link, match[1]);
        setIconLabel(link, categoryById.get(match[1]).name);
      }
    });
    document.querySelectorAll("a.brand").forEach(function (link) {
      addCategoryLink(link, "all");
      link.dataset.hubHash = "top";
    });

    function refreshRouteLinks() {
      document
        .querySelectorAll("a[data-hub-category]")
        .forEach(function (link) {
          link.setAttribute(
            "href",
            categoryUrl(
              link.dataset.hubCategory,
              link.dataset.hubHash || "resources",
            ),
          );
          if (link.closest(".category-filters")) {
            const active = link.dataset.hubCategory === category;
            link.classList.toggle("active", active);
            link.setAttribute("aria-pressed", String(active));
          }
        });
    }

    function updateMetadata() {
      const item = categoryById.get(category);
      const title = item
        ? item.name + " | Dreams Resource Hub"
        : "Dreams Resource Hub | Business, Training & AI Resources";
      const description = item
        ? "Explore DREAMS " +
          item.name.toLowerCase() +
          " resources. " +
          item.tagline +
          ". Find useful tools and destinations in the Dreams Business Resources collection."
        : "Explore " +
          resources.length +
          " DREAMS destinations for business solutions, renewal income, AI, training, health benefits, and calculators. Personalize your referral links in one hub.";
      document.title = title;
      ['meta[property="og:title"]', 'meta[name="twitter:title"]'].forEach(
        function (selector) {
          const node = document.querySelector(selector);
          if (node) node.setAttribute("content", title);
        },
      );
      [
        'meta[name="description"]',
        'meta[property="og:description"]',
        'meta[name="twitter:description"]',
      ].forEach(function (selector) {
        const node = document.querySelector(selector);
        if (node) node.setAttribute("content", description);
      });
      const canonical = new URL(
        category === "all"
          ? siteRoot.protocol === "file:"
            ? "index.html"
            : "./"
          : "resources/" +
            category +
            "/" +
            (siteRoot.protocol === "file:" ? "index.html" : ""),
        siteRoot,
      ).href;
      const canonicalNode = document.querySelector('link[rel="canonical"]');
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (canonicalNode) canonicalNode.setAttribute("href", canonical);
      if (ogUrl) ogUrl.setAttribute("content", canonical);
      document.body.dataset.category = category;
    }

    function updateCardReferral(card, resource) {
      if (!resource) return;
      const url = personalizeReferralUrl(resource.url, agentId);
      setText(
        card,
        ".resource-link > span",
        url.replace(/^https:\/\//, "").replace(/\/$/, ""),
      );
      const copy = card.querySelector(".resource-copy");
      if (!copy) return;
      let personalized = copy.querySelector(".resource-personalized-note");
      const supported = referralKind(resource.url);
      if (agentId && supported) {
        if (!personalized) {
          personalized = element(
            "span",
            "access-note resource-personalized-note",
          );
          copy.appendChild(personalized);
        }
        personalized.textContent = "Personalized with " + agentId;
      } else if (personalized) {
        personalized.remove();
      }
    }

    // Each direct copy follows the link that is live at the time of the click.
    // The separate Share card action keeps a deep link back to the collection.
    const manual = document.getElementById("manual-copy");
    const copiedButtons = new Map();
    function resetButton(button) {
      clearTimeout(copiedButtons.get(button));
      copiedButtons.delete(button);
      button.classList.remove("is-copied");
      button.replaceChildren(controlIcon("copy", 16), "Copy Link");
    }
    function directCopy(link, resource) {
      const button = element("button", "copy-link");
      button.type = "button";
      button.setAttribute("aria-label", "Copy Link for " + resource.name);
      resetButton(button);
      button.addEventListener("click", async function () {
        const url = link.href;
        try {
          await navigator.clipboard.writeText(url);
        } catch (_) {
          if (!manual || !manual.showModal) {
            window.prompt("Copy this link", url);
            return;
          }
          const field = manual.querySelector("input");
          field.value = url;
          manual.showModal();
          field.select();
          return;
        }
        clearTimeout(copiedButtons.get(button));
        button.classList.add("is-copied");
        button.replaceChildren(controlIcon("check", 16), "Copied!");
        announce(resource.name + " link copied.");
        copiedButtons.set(button, window.setTimeout(() => resetButton(button), 2000));
      });
      return button;
    }

    function setPreview(image, resource, containClass) {
      image.src = thumbnail(resource);
      image.alt = resource.name + " website preview";
      const contain = Number(resource.id) === 10 || Boolean(resource.poster);
      image.classList.toggle(containClass, contain);
      if (contain) image.parentElement.style.setProperty("--poster", "url(" + JSON.stringify(image.src) + ")");
      else image.parentElement.style.removeProperty("--poster");
    }

    function makeCard(resource, index) {
      const card = cardTemplate.cloneNode(true);
      const item = categoryById.get(resource.category);
      card.id = "resource-" + resource.slug;
      card.dataset.resourceId = String(resource.id);
      card.style.setProperty("--accent-color", item ? item.color : "#e7bd70");
      card.hidden = false;
      const main = card.querySelector("a.resource-main");
      if (main) {
        main.target = "_blank";
        main.rel = "noopener noreferrer";
        main.setAttribute(
          "aria-label",
          "Open " + resource.name + " in a new tab",
        );
        rememberLink(main, resource.url);
      }
      const image = card.querySelector(".resource-thumbnail img");
      if (image) {
        setPreview(image, resource, "resource-thumbnail--contain");
        image.loading = "lazy";
        image.decoding = "async";
        image.width = 960;
        image.height = 600;
      }
      setText(
        card,
        ".resource-number",
        pad(index + 1) + " / " + resources.length,
      );
      setText(card, ".category-label", item ? item.name : resource.category);
      setText(card, ".resource-copy h3", resource.name);
      setText(card, ".resource-copy > p", resource.description);
      const tags = card.querySelector(".resource-tags");
      if (tags) {
        tags.replaceChildren();
        (Array.isArray(resource.keyUses) ? resource.keyUses : [])
          .slice(0, 2)
          .forEach(function (tag) {
            tags.appendChild(element("span", "", tag));
          });
      }
      card.querySelectorAll(".access-note").forEach(function (note) {
        note.remove();
      });
      const copy = card.querySelector(".resource-copy");
      if (copy && resource.accessNote)
        copy.appendChild(element("span", "access-note", resource.accessNote));
      updateCardReferral(card, resource);
      const share = card.querySelector(".resource-share");
      if (share) {
        const actions = element("div", "resource-actions");
        share.replaceWith(actions);
        if (main && referralKind(resource.url)) actions.appendChild(directCopy(main, resource));
        actions.appendChild(share);
        share.type = "button";
        share.setAttribute("aria-label", "Copy deep link to " + resource.name);
        share.title = "Copy a link to this card in the hub";
        setText(share, "span", "Share card");
        share.addEventListener("click", function () {
          const url = hubShareUrl(resource);
          copyText(url, "Copy this resource link:").then(function (copied) {
            setText(share, "span", copied ? "Copied" : "Share card");
            announce(
              copied
                ? "Resource link copied for " + resource.name + "."
                : "Clipboard unavailable. Copy the resource link manually: " +
                    url,
            );
            if (!copied) showCopyFallback(card, url, "Resource link");
            window.setTimeout(function () {
              setText(share, "span", "Share card");
            }, 2000);
          });
        });
      }
      return card;
    }

    if (cardTemplate && grid) {
      // One clone per data record; never substitute unrelated resources.
      resources.forEach(function (resource, index) {
        cards.set(Number(resource.id), makeCard(resource, index));
      });
    }

    function matchesFilters(resource) {
      if (category !== "all" && resource.category !== category && resource.relatedCategory !== category) return false;
      const needle = query.trim().toLowerCase();
      if (!needle) return true;
      const item = categoryById.get(resource.category);
      const haystack = [
        resource.name,
        resource.description,
        resource.tagline,
        resource.url,
        (resource.keyUses || []).join(" "),
        item ? item.name : "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    }

    let empty = library && library.querySelector(".empty-state");
    function makeEmptyState() {
      const node = element("div", "empty-state");
      node.appendChild(element("h3", "", "No resources found."));
      node.appendChild(
        element(
          "p",
          "",
          "Try a different keyword or explore the full collection.",
        ),
      );
      const reset = element("button", "button button-primary", "Reset filters");
      reset.type = "button";
      reset.addEventListener("click", function () {
        query = "";
        if (searchInput) searchInput.value = "";
        changeCategory("all", "resources");
      });
      node.appendChild(reset);
      return node;
    }

    function renderLibrary() {
      const visible = resources.filter(matchesFilters);
      if (grid && cardTemplate) {
        const fragment = document.createDocumentFragment();
        visible.forEach(function (resource) {
          fragment.appendChild(cards.get(Number(resource.id)));
        });
        grid.replaceChildren(fragment);
        grid.hidden = !visible.length;
        grid.style.display = visible.length ? "" : "none";
        if (empty) empty.remove();
        if (!visible.length) {
          empty = makeEmptyState();
          grid.insertAdjacentElement("afterend", empty);
        }
      }
      const count =
        library && library.querySelector('.library-status [role="status"]');
      if (count) {
        count.replaceChildren(
          document.createTextNode("Showing "),
          element("strong", "", visible.length),
          document.createTextNode(
            " of " +
              resources.length +
              " resources" +
              (query ? " for “" + query + "”" : ""),
          ),
        );
      }
      refreshRouteLinks();
      updateMetadata();
      scheduleRail();
    }

    let clearSearch = document.querySelector(
      '.search-box button[aria-label="Clear search"]',
    );
    if (searchInput && !clearSearch) {
      clearSearch = element("button", "");
      clearSearch.type = "button";
      clearSearch.setAttribute("aria-label", "Clear search");
      clearSearch.appendChild(controlIcon("close", 15));
      searchInput.parentElement.appendChild(clearSearch);
    }
    function updateSearch() {
      if (clearSearch) {
        clearSearch.hidden = !query;
        clearSearch.style.display = query ? "" : "none";
      }
    }
    function setSearch(value) {
      query = value;
      if (searchInput) searchInput.value = value;
      renderLibrary();
      updateSearch();
      const next = replaceQueryField(
        window.location.href,
        "q",
        query ? query : null,
      );
      if (!writeHistory("replaceState", next))
        announce("Search applied. Browser history is unavailable.");
    }
    if (searchInput)
      searchInput.addEventListener("input", function () {
        setSearch(searchInput.value);
      });
    if (clearSearch)
      clearSearch.addEventListener("click", function () {
        setSearch("");
        if (searchInput) searchInput.focus();
      });

    function changeCategory(next, hash) {
      if (!isCategory(next)) return;
      category = next;
      renderLibrary();
      updateSearch();
      writeCategoryHistory(
        categoryUrl(next, hash || "resources"),
        hash || "resources",
      );
      scrollToId(hash || "resources");
    }

    // Launchpad positions and collection numbers follow the same resource order.
    document
      .querySelectorAll(".hero-launchpad__card")
      .forEach(function (card, index) {
        const link = card.querySelector(".hero-launchpad__link");
        const id = Number(card.dataset.resourceId);
        const resource = byId.get(id);
        if (!resource) return;
        const item = categoryById.get(resource.category);
        if (referralKind(resource.url)) card.appendChild(directCopy(link, resource));
        link.setAttribute(
          "aria-label",
          "Open " + resource.name + " in a new tab",
        );
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        rememberLink(link, resource.url);
        setText(link, ".hero-launchpad__resource-name", resource.name);
        setText(link, ".hero-launchpad__tagline", resource.tagline);
        setText(
          link,
          ".hero-launchpad__category",
          item ? item.short : resource.category,
        );
        setText(link, ".hero-launchpad__index", pad(index + 1));
        const image = link.querySelector("img");
        if (image) {
          image.src = thumbnail(resource);
          image.alt = "";
          image.loading = index < 4 ? "eager" : "lazy";
        }
      });
    const heroExplore = document.querySelector(
      ".hero-launchpad__footer a[href]",
    );
    setIconLabel(heroExplore, "Explore all " + resources.length + " resources");
    document.querySelectorAll(".path-card").forEach(function (link, index) {
      const resource = byId.get([6, 1, 8][index]);
      if (!resource) return;
      rememberLink(link, resource.url);
      if (referralKind(resource.url)) {
        const card = element("div", "path-card path-card--shareable");
        link.classList.remove("path-card");
        link.replaceWith(card);
        card.append(link, directCopy(link, resource));
      }
    });

    function copyText(url, promptLabel) {
      return Promise.resolve()
        .then(function () {
          if (!navigator.clipboard || !navigator.clipboard.writeText)
            throw new Error("Clipboard unavailable");
          return navigator.clipboard.writeText(url);
        })
        .then(
          function () {
            return true;
          },
          function () {
            // Opening a prompt is not evidence of a successful copy.
            try {
              window.prompt(promptLabel, url);
            } catch (error) {
              /* Inline fallback remains available. */
            }
            return false;
          },
        );
    }

    function showCopyFallback(container, url, label) {
      let fallback = container.querySelector(".referral-copy-fallback");
      if (!fallback) {
        fallback = element("div", "referral-copy-fallback");
        const fieldLabel = element("label", "", label);
        const field = element("input", "referral-input referral-copy-input");
        field.type = "text";
        field.readOnly = true;
        field.setAttribute("aria-label", label);
        fieldLabel.appendChild(field);
        fallback.appendChild(fieldLabel);
        container.appendChild(fallback);
        field.addEventListener("focus", function () {
          field.select();
        });
      }
      const field = fallback.querySelector("input");
      if (field) field.value = url;
    }

    function clearCopyFeedback() {
      copiedButtons.forEach((timer, button) => resetButton(button));
      if (manual && manual.open) manual.close();
      if (copyStatus) copyStatus.textContent = "";
      document
        .querySelectorAll(".referral-copy-fallback")
        .forEach(function (node) {
          node.remove();
        });
    }

    let errorNode = form && form.querySelector(".referral-error");
    if (form && !errorNode) {
      errorNode = element("p", "referral-error");
      errorNode.id = "dreams-agent-id-error";
      errorNode.setAttribute("role", "alert");
      errorNode.hidden = true;
      errorNode.style.display = "none";
      form.appendChild(errorNode);
    }
    const helpNode = form && form.querySelector(".referral-help");
    function setError(message) {
      if (errorNode) {
        errorNode.textContent = message;
        errorNode.hidden = !message;
        errorNode.style.display = message ? "" : "none";
      }
      if (input) {
        input.setAttribute("aria-invalid", String(Boolean(message)));
        input.setAttribute(
          "aria-describedby",
          [helpNode && helpNode.id, message && errorNode && errorNode.id]
            .filter(Boolean)
            .join(" "),
        );
      }
    }

    function renderReferral(resetInput) {
      if (input && resetInput) input.value = agentId || "";
      if (hubCopyButton) hubCopyButton.disabled = !agentId;
      if (!status) return;
      const active = agentId
        ? agentId + " is active on " + supportedCount + " resources."
        : "Save your ID to personalize " + supportedCount + " resources.";
      const persistence =
        source === "shared" ? "From a shared link. Save ID to keep it here." :
        source === "session" ? "Active for this visit only." :
        source === "saved" ? "Saved on this device for Top10 and DBR Products." :
        "Using the original links until you save.";
      status.classList.toggle("referral-status--active", Boolean(agentId));
      status.replaceChildren(
        element("p", "", active),
        element("p", "referral-persistence", persistence),
      );
      if (notice) status.appendChild(element("p", "referral-notice", notice));
      if (historyNotice)
        status.appendChild(element("p", "referral-notice", historyNotice));
    }

    function replaceCurrentReferral() {
      // Unlike the original HTTP-only helper, this also supports local files.
      const next = replaceReferralQuery(window.location.href, agentId);
      if (!writeHistory("replaceState", next)) {
        historyNotice =
          "Your ID applies on this page, but the browser could not update this page’s address.";
      }
    }

    if (input)
      input.addEventListener("input", function () {
        setError("");
      });
    if (form)
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        const normalized = normalizeAgentId(input ? input.value : "");
        if (!normalized) {
          setError(
            "Enter AA followed by exactly 4 digits, or exactly 4 digits (for example, AA0233 or 0233).",
          );
          if (input) input.focus();
          return;
        }
        const persisted = writeAgentStorage(normalized);
        agentId = normalized;
        source = persisted ? "saved" : "session";
        sharedOverride = false;
        sessionOverride = !persisted;
        notice = "";
        setError("");
        clearCopyFeedback();
        replaceCurrentReferral();
        refreshOutgoingLinks();
        renderReferral(true);
      });
    if (clearButton)
      clearButton.addEventListener("click", function () {
        const persisted = clearAgentStorage();
        agentId = null;
        source = "original";
        sharedOverride = false;
        sessionOverride = !persisted;
        notice = persisted
          ? "Saved ID cleared. All original destinations restored."
          : "Original destinations restored for this session. Device storage could not be cleared; a previously saved ID may return on your next visit.";
        setError("");
        clearCopyFeedback();
        replaceCurrentReferral();
        refreshOutgoingLinks();
        renderReferral(true);
      });
    if (hubCopyButton)
      hubCopyButton.addEventListener("click", function () {
        if (!agentId) return;
        const url = hubShareUrl();
        if (copyStatus) copyStatus.textContent = "";
        copyText(url, "Copy your personalized hub link:").then(
          function (copied) {
            if (copyStatus)
              copyStatus.textContent = copied
                ? "Personalized hub link copied."
                : "Clipboard access is unavailable. Select and copy the exact hub link below or from the copy dialog.";
            if (!copied && panel)
              showCopyFallback(
                panel.querySelector(".referral-controls") || panel,
                url,
                "Personalized hub link",
              );
          },
        );
      });

    window.addEventListener("storage", function (event) {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      // A shared URL remains authoritative until an explicit Save/Clear.
      // A blocked Save/Clear also remains authoritative for this tab session.
      if (sharedOverride || sessionOverride) return;
      try {
        if (event.storageArea && event.storageArea !== window.localStorage)
          return;
      } catch (error) {
        return;
      }
      agentId = event.key === null ? null : normalizeAgentId(event.newValue);
      source = agentId ? "saved" : "original";
      notice = "";
      setError("");
      clearCopyFeedback();
      replaceCurrentReferral();
      refreshOutgoingLinks();
      renderReferral(true);
    });

    function setupFeatured() {
      const carousel = document.querySelector(".featured-carousel");
      if (!carousel) return;
      const ids = Array.isArray(data.featuredIds)
        ? data.featuredIds
        : ORIGINAL_FEATURED_IDS;
      const slides = ids.map(function (id) {
        return byId.get(Number(id));
      });
      if (
        slides.length !== 6 ||
        slides.some(function (resource) {
          return !resource;
        })
      ) {
        const section = carousel.closest(".featured-section");
        if (section) section.hidden = true;
        return;
      }
      const slide = carousel.querySelector(".featured-slide");
      const dots = carousel.querySelectorAll(".featured-dot");
      const rotation = carousel.querySelector("[data-carousel-rotation]");
      const previous = carousel.querySelector(
        '[aria-label="Previous resource"]',
      );
      const next = carousel.querySelector('[aria-label="Next resource"]');
      const link = carousel.querySelector(".featured-link");
      const slideStatus = carousel.querySelector('[role="status"]');
      let index = 0;
      let playing = !motion.matches;
      let hovered = false;
      let timer = null;
      let touchStart = null;

      function rotating() {
        return playing && !hovered && !document.hidden;
      }
      function updateRotation() {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
        if (rotation) {
          rotation.setAttribute(
            "aria-label",
            playing ? "Pause automatic rotation" : "Start automatic rotation",
          );
          rotation.title = playing ? "Pause carousel" : "Play carousel";
          rotation.replaceChildren(controlIcon(playing ? "pause" : "play", 16));
        }
        if (slideStatus)
          slideStatus.setAttribute("aria-live", rotating() ? "off" : "polite");
        if (rotating())
          timer = window.setTimeout(function () {
            index = (index + 1) % slides.length;
            renderSlide();
          }, ROTATION_MS);
      }
      function renderSlide() {
        const resource = slides[index];
        const item = categoryById.get(resource.category);
        if (slide) {
          slide.dataset.resourceId = String(resource.id);
          slide.setAttribute(
            "aria-label",
            index + 1 + " of " + slides.length + ": " + resource.name,
          );
        }
        const image = carousel.querySelector(".featured-image");
        if (image) {
          setPreview(image, resource, "featured-image--contain");
        }
        setText(
          carousel,
          ".featured-category",
          item ? item.name : resource.category,
        );
        setText(carousel, ".featured-name", resource.name);
        setText(carousel, ".featured-description", resource.description);
        setText(carousel, ".featured-tagline", resource.tagline);
        if (link) {
          link.dataset.resourceId = String(resource.id);
          link.setAttribute(
            "aria-label",
            "Explore resource: " + resource.name + " (opens in a new tab)",
          );
          rememberLink(link, resource.url);
          const oldCopy = carousel.querySelector(".copy-link");
          if (oldCopy) oldCopy.remove();
          if (referralKind(resource.url)) link.after(directCopy(link, resource));
        }
        const counter = carousel.querySelector(".featured-counter");
        if (counter)
          counter.replaceChildren(
            element("strong", "", pad(index + 1)),
            document.createTextNode(" / " + pad(slides.length)),
          );
        dots.forEach(function (dot, dotIndex) {
          dot.setAttribute("aria-pressed", String(dotIndex === index));
          dot.classList.toggle("active", dotIndex === index);
          dot.setAttribute(
            "aria-label",
            "Show resource " + (dotIndex + 1) + ": " + slides[dotIndex].name,
          );
        });
        if (slideStatus)
          slideStatus.textContent =
            "Resource " +
            (index + 1) +
            " of " +
            slides.length +
            ": " +
            resource.name +
            ".";
        updateRotation();
        scheduleRail();
      }
      function select(nextIndex) {
        playing = false;
        index = (nextIndex + slides.length) % slides.length;
        renderSlide();
      }
      function pause() {
        playing = false;
        updateRotation();
      }
      dots.forEach(function (dot, dotIndex) {
        dot.addEventListener("click", function () {
          select(dotIndex);
        });
      });
      if (previous)
        previous.addEventListener("click", function () {
          select(index - 1);
        });
      if (next)
        next.addEventListener("click", function () {
          select(index + 1);
        });
      if (rotation)
        rotation.addEventListener("click", function () {
          playing = !playing;
          updateRotation();
        });
      carousel.addEventListener("mouseenter", function () {
        hovered = true;
        updateRotation();
      });
      carousel.addEventListener("mouseleave", function () {
        hovered = false;
        updateRotation();
      });
      carousel.addEventListener("focusin", function (event) {
        if (!event.target.closest("[data-carousel-rotation]")) pause();
      });
      carousel.addEventListener("keydown", function (event) {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
          return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          select(index + (event.key === "ArrowRight" ? 1 : -1));
        } else if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          select(event.key === "Home" ? 0 : slides.length - 1);
        } else if (
          (event.key === " " || event.key === "Spacebar") &&
          event.target === carousel
        ) {
          event.preventDefault();
          playing = !playing;
          updateRotation();
        }
      });
      if (slide) {
        slide.addEventListener(
          "touchstart",
          function (event) {
            pause();
            const touch = event.touches[0];
            touchStart =
              event.touches.length === 1
                ? { x: touch.clientX, y: touch.clientY, scrolling: false }
                : null;
          },
          { passive: true },
        );
        slide.addEventListener(
          "touchmove",
          function (event) {
            if (!touchStart) return;
            if (event.touches.length !== 1) {
              touchStart = null;
              return;
            }
            const touch = event.touches[0];
            const dx = Math.abs(touch.clientX - touchStart.x);
            const dy = Math.abs(touch.clientY - touchStart.y);
            if (dy > 12 && dy > dx) touchStart.scrolling = true;
          },
          { passive: true },
        );
        slide.addEventListener(
          "touchend",
          function (event) {
            const start = touchStart;
            const touch = event.changedTouches[0];
            touchStart = null;
            if (!start || !touch || start.scrolling) return;
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.4)
              select(index + (dx < 0 ? 1 : -1));
          },
          { passive: true },
        );
        slide.addEventListener(
          "touchcancel",
          function () {
            touchStart = null;
          },
          { passive: true },
        );
      }
      document.addEventListener("visibilitychange", updateRotation);
      listenForMediaChange(motion, function () {
        if (motion.matches) pause();
      });
      window.addEventListener("pagehide", function () {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
      });
      window.addEventListener("pageshow", updateRotation);
      updateFeaturedLink = function () {
        if (link) rememberLink(link, slides[index].url);
      };
      renderSlide();
    }

    function setupMenu() {
      const toggle = document.querySelector(".menu-toggle");
      const nav = document.querySelector(".main-nav");
      if (!toggle || !nav) return;
      toggle.type = "button";
      if (!nav.id) nav.id = "dreams-main-navigation";
      toggle.setAttribute("aria-controls", nav.id);
      function setOpen(open) {
        nav.classList.toggle("is-open", open);
        toggle.setAttribute("aria-expanded", String(open));
        toggle.setAttribute(
          "aria-label",
          open ? "Close navigation" : "Open navigation",
        );
        toggle.replaceChildren(controlIcon(open ? "close" : "menu", 22));
      }
      toggle.addEventListener("click", function (event) {
        // Replacing the icon detaches the click target. Do not let the outside
        // click handler interpret that original SVG as a click outside the menu.
        event.stopPropagation();
        setOpen(!nav.classList.contains("is-open"));
      });
      nav.addEventListener("click", function (event) {
        if (event.target.closest("a")) setOpen(false);
      });
      document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && nav.classList.contains("is-open")) {
          setOpen(false);
          toggle.focus();
        }
      });
      document.addEventListener("click", function (event) {
        if (!nav.contains(event.target) && !toggle.contains(event.target))
          setOpen(false);
      });
      setOpen(false);
    }

    function maximumScroll() {
      return Math.max(
        0,
        Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
        ) - window.innerHeight,
      );
    }
    function sectionPosition(index) {
      if (index === 0) return 0;
      const section = document.getElementById(SECTIONS[index].id);
      if (!section) return null;
      const padding =
        Number.parseFloat(
          window.getComputedStyle(document.documentElement).scrollPaddingTop,
        ) || 0;
      const margin =
        Number.parseFloat(window.getComputedStyle(section).scrollMarginTop) ||
        0;
      return Math.max(
        0,
        section.getBoundingClientRect().top + window.scrollY - padding - margin,
      );
    }
    function scrollState() {
      const maximum = maximumScroll();
      const position = Math.max(0, Math.min(window.scrollY, maximum));
      const atTop = position <= 1;
      const atBottom = maximum - position <= 1;
      let currentIndex = 0;
      for (let index = 1; index < SECTIONS.length; index += 1) {
        const top = sectionPosition(index);
        if (top !== null && position + 2 >= top) currentIndex = index;
      }
      if (atBottom && !atTop) currentIndex = SECTIONS.length - 1;
      if (atTop) currentIndex = 0;
      return { currentIndex: currentIndex, atTop: atTop, atBottom: atBottom };
    }
    function scrollToPosition(top) {
      window.scrollTo({
        top: Math.max(0, Math.min(top, maximumScroll())),
        behavior: scrollBehavior(),
      });
    }
    function scrollToSection(index) {
      const top = sectionPosition(index);
      if (top !== null) scrollToPosition(top);
    }
    function scrollToId(id) {
      const index = SECTIONS.findIndex(function (section) {
        return section.id === id;
      });
      if (index >= 0) scrollToSection(index);
      else {
        const target = document.getElementById(id);
        if (target)
          target.scrollIntoView({
            behavior: scrollBehavior(),
            block: id.indexOf("resource-") === 0 ? "center" : "start",
          });
      }
    }

    function setupRail() {
      const rail = document.querySelector(".scroll-rail");
      if (!rail) return;
      const arrows = rail.querySelectorAll(".scroll-rail__arrow");
      const dots = rail.querySelectorAll(".scroll-rail__section");
      let frame = null;
      function update() {
        frame = null;
        const state = scrollState();
        dots.forEach(function (dot, index) {
          const active = index === state.currentIndex;
          if (active) dot.setAttribute("aria-current", "location");
          else dot.removeAttribute("aria-current");
          dot.classList.toggle("active", active);
        });
        const upLabel = state.atTop
          ? "At top of page"
          : state.currentIndex === 0
            ? "Scroll to page top"
            : "Previous section: " + SECTIONS[state.currentIndex - 1].label;
        const downLabel = state.atBottom
          ? "At bottom of page"
          : state.currentIndex === SECTIONS.length - 1
            ? "Scroll to page bottom"
            : "Next section: " + SECTIONS[state.currentIndex + 1].label;
        if (arrows[0]) {
          arrows[0].disabled = state.atTop;
          arrows[0].setAttribute("aria-label", upLabel);
          arrows[0].title = upLabel;
        }
        if (arrows[1]) {
          arrows[1].disabled = state.atBottom;
          arrows[1].setAttribute("aria-label", downLabel);
          arrows[1].title = downLabel;
        }
      }
      scheduleRail = function () {
        if (frame === null) frame = window.requestAnimationFrame(update);
      };
      function move(direction) {
        const next = scrollState().currentIndex + direction;
        if (next < 0) scrollToPosition(0);
        else if (next >= SECTIONS.length) scrollToPosition(maximumScroll());
        else scrollToSection(next);
      }
      if (arrows[0])
        arrows[0].addEventListener("click", function () {
          move(-1);
        });
      if (arrows[1])
        arrows[1].addEventListener("click", function () {
          move(1);
        });
      dots.forEach(function (dot, index) {
        dot.addEventListener("click", function () {
          scrollToSection(index);
        });
      });
      window.addEventListener("scroll", scheduleRail, { passive: true });
      window.addEventListener("resize", scheduleRail);
      window.addEventListener("load", scheduleRail);
      document.addEventListener("load", scheduleRail, true);
      if (window.ResizeObserver)
        new ResizeObserver(scheduleRail).observe(document.body);
      scheduleRail();
    }

    function hashId() {
      try {
        return decodeURIComponent(window.location.hash.slice(1));
      } catch (error) {
        return "";
      }
    }
    function revealHash(scroll) {
      const id = hashId();
      if (id.indexOf("resource-") === 0) {
        const resource = resources.find(function (item) {
          return "resource-" + item.slug === id;
        });
        if (resource && !matchesFilters(resource)) {
          category = "all";
          query = "";
          if (searchInput) searchInput.value = "";
          renderLibrary();
          updateSearch();
          writeHistory(
            "replaceState",
            replaceQueryField(window.location.href, "q", null),
          );
        }
      }
      if (scroll && id)
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            scrollToId(id);
          });
        });
    }

    document.addEventListener("click", function (event) {
      const link = event.target.closest("a[href]");
      if (
        !link ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      if (link.hasAttribute("download") || link.target === "_blank") return;
      if (link.dataset.hubCategory) {
        event.preventDefault();
        changeCategory(
          link.dataset.hubCategory,
          link.dataset.hubHash || "resources",
        );
        return;
      }
      // Same-page section links keep the current query/refid and respect reduced
      // motion even when the stylesheet enables smooth scrolling globally.
      const href = link.getAttribute("href");
      if (href && href.charAt(0) === "#" && href.length > 1) {
        let id;
        try {
          id = decodeURIComponent(href.slice(1));
        } catch (error) {
          return;
        }
        if (!document.getElementById(id)) return;
        event.preventDefault();
        const url = new URL(window.location.href);
        url.hash = href.slice(1);
        writeHistory("pushState", url.href);
        scrollToId(id);
      }
    });
    document
      .querySelectorAll('.category-filters a[role="button"]')
      .forEach(function (link) {
        link.addEventListener("keydown", function (event) {
          if (event.key === " " || event.key === "Spacebar") {
            event.preventDefault();
            link.click();
          }
        });
      });
    window.addEventListener("popstate", function () {
      loadLocationState(true);
      setError("");
      clearCopyFeedback();
      refreshOutgoingLinks();
      renderReferral(true);
      renderLibrary();
      updateSearch();
      revealHash(true);
    });
    window.addEventListener("hashchange", function () {
      revealHash(true);
    });

    loadLocationState(false);
    setupRail();
    setupMenu();
    setupFeatured();
    refreshOutgoingLinks();
    renderReferral(true);
    renderLibrary();
    updateSearch();
    // This stores only an in-memory history snapshot. It does NOT save an ID.
    writeHistory("replaceState", window.location.href);
    revealHash(true);
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
