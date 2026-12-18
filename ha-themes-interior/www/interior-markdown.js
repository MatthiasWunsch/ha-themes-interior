// Interior: markdown cards keep their size from the first frame.
//
// A markdown card (also as a view header, e.g. "# Living room") renders its text in two
// async steps: the content goes to the server as a template (render_template subscription),
// and the result is turned into HTML in a web worker. Until both are back the card is
// empty, a few pixels high. When the text arrives the card grows and pushes everything
// below it down, a visible layout shift on every fresh page load. HA keeps both results in
// in-memory caches, so revisiting a view within the same session is steady; a reload or a
// newly opened app starts empty again.
//
// Fix: the same two caches, persisted in localStorage. On the first render the card takes
// the last known template result and the markdown element the last rendered HTML, so the
// card has its real height before the first paint. HA's live results replace them as soon
// as they arrive (usually identical; a changed template value just updates in place).
// On the very first visit, plain headings like "# Overview" are rendered right away too.
//
// Disable for before/after comparisons: window.__interiorMarkdown = true before load.
// Loaded as /local/interior-markdown.js via frontend → extra_module_url.
(() => {
  if (window.__interiorMarkdown) return;
  window.__interiorMarkdown = true;

  const STORE = "interior-markdown-cache";
  const MAX_ENTRIES = 80;
  const MAX_LENGTH = 16000;

  // FNV-1a, enough to key short strings
  const hash = (s) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36) + ":" + s.length;
  };

  let cache;
  const load = () => {
    if (cache) return cache;
    try {
      cache = JSON.parse(localStorage.getItem(STORE)) || {};
    } catch (e) {
      cache = {};
    }
    return cache;
  };
  let saveQueued = false;
  const save = () => {
    if (saveQueued) return;
    saveQueued = true;
    setTimeout(() => {
      saveQueued = false;
      const keys = Object.keys(cache);
      // Oldest first (insertion order); drop the surplus
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) delete cache[k];
      try {
        localStorage.setItem(STORE, JSON.stringify(cache));
      } catch (e) {
        /* quota: not worth more than skipping */
      }
    }, 500);
  };
  const get = (key) => load()[key];
  const put = (key, value) => {
    if (typeof value !== "string" || value.length > MAX_LENGTH) return;
    const c = load();
    if (c[key] === value) return;
    delete c[key]; // re-insert as newest
    c[key] = value;
    save();
  };

  // Step 0: the markdown card is one of HA's lazily loaded cards; its code is only fetched
  // once a view that uses it renders, so on a fresh load the card shows up a moment after
  // the others. Start that download as soon as the dashboard panel is loaded, in parallel
  // with the dashboard config.
  {
    let helpers = window.loadCardHelpers;
    const preload = (fn) =>
      fn()
        .then((h) => h.createCardElement({ type: "markdown", content: " " }))
        .catch(() => {});
    if (helpers) preload(helpers);
    else
      Object.defineProperty(window, "loadCardHelpers", {
        configurable: true,
        enumerable: true,
        get: () => helpers,
        set(fn) {
          helpers = fn;
          Object.defineProperty(window, "loadCardHelpers", { value: fn, writable: true, configurable: true, enumerable: true });
          if (typeof fn === "function") preload(fn);
        },
      });
  }

  // Without a stored result (first visit on a device), plain content can still be shown
  // right away: content without template syntax renders to itself, and content made only of
  // plain headings ("# Overview") converts to HTML exactly as HA's markdown worker does.
  const isTemplate = (c) => /\{\{|\{%|\{#/.test(c);
  const escapeHtml = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const quickHtml = (content) => {
    const lines = content.split("\n").filter((l) => l.trim());
    if (!lines.length || lines.length > 4) return undefined;
    let html = "";
    for (const line of lines) {
      const m = /^(#{1,6})[ \t]+([^*_`[\]<>&\\|~#!]+?)[ \t]*$/.exec(line);
      if (!m) return undefined;
      html += `<h${m[1].length}>${escapeHtml(m[2])}</h${m[1].length}>\n`;
    }
    return html;
  };

  // Step 1: template result of the markdown card (hui-markdown-card)
  customElements.whenDefined("hui-markdown-card").then((Card) => {
    const proto = Card.prototype;
    if (proto.__interiorMarkdown) return;
    proto.__interiorMarkdown = true;
    const keyOf = (card) => card._config && "t" + hash(JSON.stringify(card._config));

    const willUpdate = proto.willUpdate;
    proto.willUpdate = function (changed) {
      willUpdate.call(this, changed);
      if (this._config && !this._templateResult) {
        const stored = get(keyOf(this));
        const content = this._config.content;
        const quick = stored !== undefined ? stored : typeof content === "string" && !isTemplate(content) ? content : undefined;
        if (quick !== undefined) {
          this._templateResult = {
            result: quick,
            listeners: { all: false, domains: [], entities: [], time: false },
          };
          this.__interiorStale = true;
        }
      }
    };

    const updated = proto.updated;
    proto.updated = function (changed) {
      updated.call(this, changed);
      if (!changed.has("_templateResult")) return;
      // A replaced value means HA's live result has arrived
      if (changed.get("_templateResult")) this.__interiorStale = false;
      if (this._templateResult && !this.__interiorStale) put(keyOf(this), this._templateResult.result);
    };
  });

  // Step 2: rendered HTML of the markdown element (ha-markdown-element, the worker step)
  customElements.whenDefined("ha-markdown-element").then((El) => {
    const proto = El.prototype;
    if (proto.__interiorMarkdown || typeof proto._render !== "function") return;
    proto.__interiorMarkdown = true;
    const keyOf = (el) =>
      "h" + hash(JSON.stringify([String(el.content), !!el.breaks, !!el.allowSvg, !!el.allowDataUrl, !!el.rewriteUrl]));

    const willUpdate = proto.willUpdate;
    proto.willUpdate = function (changed) {
      willUpdate.call(this, changed); // HA's own in-memory cache first
      if (!this.cache || this.innerHTML || this.content === undefined) return;
      let stored = get(keyOf(this));
      if (stored === undefined && !this.allowSvg && !this.rewriteUrl) stored = quickHtml(String(this.content));
      if (stored === undefined) return;
      // Placeholder nodes in front of Lit's render part; removed once HA has rendered
      const tpl = document.createElement("template");
      tpl.innerHTML = stored;
      this.__interiorPrefill = [...tpl.content.childNodes];
      this.prepend(tpl.content);
    };

    const render = proto._render;
    proto._render = async function (...args) {
      try {
        return await render.apply(this, args);
      } finally {
        // HA's render has appended the real content (same microtask chain, before paint)
        if (this.__interiorPrefill) {
          for (const n of this.__interiorPrefill) n.remove();
          this.__interiorPrefill = undefined;
        }
        if (this.cache && this.content !== undefined) put(keyOf(this), this.innerHTML);
      }
    };
  });
})();
