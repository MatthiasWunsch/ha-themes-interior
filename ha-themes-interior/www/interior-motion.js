// Interior: shared motion system.
//
// The theme defines one set of curves and durations (rf-ease-*, rf-dur-*); HA's own
// durations and Web Awesome's easing are mapped onto them in the theme. This script adds
// what a theme variable alone can't reach:
//
// 1) Dialogs (more-info and every other HA dialog) arrive gently: they fade in from 97%
//    and rise a few pixels on rf-ease-out, instead of HA's pop from 80% on plain "ease".
//    They leave faster on rf-ease-in. On phones, the bottom sheet slides in on the same
//    entrance curve. The keyframes live in wa-dialog's / wa-drawer's shadow root.
// 2) Toggles settle with a subtle spring: the switch thumb (ha-switch, entity rows and
//    settings) overshoots by ~1.5px and settles; the large toggle (tile feature, more-info
//    light/switch) by 1.5% of its travel, so it stays inside the track. Curves are CSS
//    linear() springs (rf-ease-spring, rf-ease-spring-soft); browsers without linear()
//    keep HA's transition.
// 3) Light/dark crossfade: when HA applies a different theme or mode (system switch in
//    "auto", or a pick in the profile), the change is run inside a View Transition, so
//    the whole page crossfades over rf-dur-theme instead of snapping. HA writes the theme
//    as inline variables on <html> in one synchronous loop; this script holds those
//    writes back for one microtask, and if they change the page's colors it hands them
//    to document.startViewTransition(), which first captures the old look. Writes that
//    don't change colors are applied at the end of the same task, before any paint.
//    Afterwards it repeats HA's follow-up (html background, meta theme-color), which HA
//    computed while the old values were still in place.
// 5) Page changes: a new page (sidebar panel, settings subpage) or dashboard view fades in
//    over rf-dur-page instead of popping in half-built. HA's routers and hui-root swap the
//    page element with appendChild; this script wraps that call on their classes and fades
//    the new element (opacity only, so nothing inside changes position or stacking). Views
//    that build their layout later (strategies) fade with their hui-view; fades never stack.
// 6) Layout shifts: when cards move because something above them changed (a conditional
//    card appears, a card grows, the badge row wraps), they glide to their new place over
//    rf-dur-shift (FLIP: the move is measured after layout, before paint, and played back
//    as a translate). Cards that appear later (condition met) fade in over rf-dur-appear.
//    Not during the first moments of a view (the page fade covers it), on window resizes,
//    or in edit mode (drag and drop has its own motion).
// 4) Reduced motion: HA drops its durations to 1ms under prefers-reduced-motion, but the
//    theme's inline variables would win over HA's stylesheet. A small document sheet puts
//    the 1ms back with !important. Dialog, spring and crossfade extras only run with
//    prefers-reduced-motion: no-preference.
//
// Every rule falls back to HA's own value when the Interior tokens are missing, so other
// themes look and move as before. Tile hover stays still on purpose (hover lift flickered).
// Loaded as /local/interior-motion.js via frontend → extra_module_url.
(() => {
  if (window.__interiorMotion) return;
  window.__interiorMotion = true;

  const root = document.documentElement;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ── 4) Reduced motion: put HA's 1ms back over the theme's inline durations ──
  const docSheet = new CSSStyleSheet();
  docSheet.replaceSync(`
    @media (prefers-reduced-motion: reduce) {
      html {
        --ha-animation-duration-fast: 1ms !important;
        --ha-animation-duration-normal: 1ms !important;
        --ha-animation-duration-slow: 1ms !important;
        --ha-dialog-show-duration: 1ms !important;
        --ha-dialog-hide-duration: 1ms !important;
      }
    }
    /* 3) The theme crossfade, only while this script runs one (class on <html>). */
    html.rf-theme-fade::view-transition-old(root),
    html.rf-theme-fade::view-transition-new(root) {
      animation-duration: var(--rf-dur-theme, 450ms);
      animation-timing-function: var(--rf-ease-inout, ease-in-out);
    }
  `);
  try {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, docSheet];
  } catch (e) {
    // Older browsers: no reduced-motion fix, nothing else breaks.
  }

  // ── 1) + 2) Dialogs and toggles: one sheet in every shadow root ──
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    @media (prefers-reduced-motion: no-preference) {
      /* Dialog panel (wa-dialog inside ha-wa-dialog / ha-adaptive-dialog). The backdrop
         keeps HA's fade, it now runs on the theme's durations. */
      :host(wa-dialog) .dialog.show {
        animation: rf-dialog-in var(--show-duration, 340ms) var(--rf-ease-out, ease) both;
      }
      :host(wa-dialog) .dialog.hide {
        animation: rf-dialog-out var(--hide-duration, 160ms) var(--rf-ease-in, ease) both;
      }
      @keyframes rf-dialog-in {
        from {
          opacity: 0;
          scale: var(--rf-dialog-enter-scale, 0.8);
          translate: 0 var(--rf-dialog-enter-y, 0px);
        }
        to { opacity: 1; scale: 1; translate: 0 0; }
      }
      @keyframes rf-dialog-out {
        from { opacity: 1; scale: 1; translate: 0 0; }
        to {
          opacity: 0;
          scale: var(--rf-dialog-enter-scale, 0.8);
          translate: 0 calc(var(--rf-dialog-enter-y, 0px) * 0.5);
        }
      }
      /* Bottom sheet on phones: same entrance curve. HA sets its duration in code. */
      :host(wa-drawer) .drawer.show.bottom {
        animation-timing-function: var(--rf-ease-out, ease);
      }
    }

    @media (prefers-reduced-motion: no-preference) {
      @supports (transition-timing-function: linear(0, 1)) {
        /* Switch thumb: the travel springs, colors keep the quiet default curve. */
        :host(ha-switch) .switch .thumb,
        :host(wa-switch) .switch .thumb {
          transition:
            translate var(--rf-dur-spring, var(--wa-transition-normal, 150ms)) var(--rf-ease-spring, var(--wa-transition-easing, ease)),
            background-color var(--wa-transition-normal, 150ms) var(--wa-transition-easing, ease),
            border-color var(--wa-transition-normal, 150ms) var(--wa-transition-easing, ease),
            box-shadow var(--wa-transition-normal, 150ms) var(--wa-transition-easing, ease);
        }
        /* Large toggle (tile toggle feature, more-info light/switch/fan). */
        :host(ha-control-switch) .switch .button {
          transition:
            transform var(--rf-dur-spring, 180ms) var(--rf-ease-spring-soft, ease-in-out),
            background-color var(--rf-dur-base, 180ms) var(--rf-ease, ease-in-out);
        }
        :host(ha-control-switch) .switch .background {
          transition: background-color var(--rf-dur-base, 180ms) var(--rf-ease, ease-in-out);
        }
      }
    }
  `);

  // ── 5) + 6) Page fades and layout glides ──
  const motionOk = () => !calm.matches && document.visibilityState === "visible";
  let tokens = null;
  const token = (name, fallback) => {
    if (!tokens) {
      tokens = getComputedStyle(root);
      requestAnimationFrame(() => (tokens = null));
    }
    const v = tokens.getPropertyValue(name).trim();
    const n = parseFloat(v);
    if (!v || Number.isNaN(n)) return fallback;
    return v.endsWith("ms") ? n : v.endsWith("s") ? n * 1000 : n;
  };
  const curve = (name, fallback) => {
    const v = (tokens || getComputedStyle(root)).getPropertyValue(name).trim();
    return v || fallback;
  };
  const parentOf = (n) => n.parentNode instanceof ShadowRoot ? n.parentNode.host : n.parentNode;

  // 5) Fade an element that just replaced the page, unless something around it is fading.
  const fading = new Set();
  const fadeIn = (el) => {
    if (!(el instanceof HTMLElement) || !motionOk()) return;
    for (let n = parentOf(el); n; n = parentOf(n)) if (fading.has(n)) return;
    const anim = el.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: token("--rf-dur-page", 200),
      easing: curve("--rf-ease-out", "ease-out"),
    });
    fading.add(el);
    const end = () => fading.delete(el);
    anim.finished.then(end, end);
  };
  // Wrap appendChild on a custom element class (own property on its prototype).
  const wrapAppend = (proto, test) => {
    if (!proto || Object.prototype.hasOwnProperty.call(proto, "__rfAppend")) return;
    const orig = proto.appendChild;
    proto.__rfAppend = true;
    proto.appendChild = function (node) {
      const result = orig.call(this, node);
      try {
        if (this.isConnected && test(this, node)) fadeIn(node);
      } catch (e) {
        // Never get in the way of HA's own page swap.
      }
      return result;
    };
  };
  // HA's routers (sidebar panels, settings subpages, …) share one base class that renders
  // into itself and swaps pages with appendChild; find it from partial-panel-resolver.
  customElements.whenDefined("partial-panel-resolver").then(() => {
    // partial-panel-resolver overrides createLoadingScreen too: take the deepest class.
    let base = null;
    for (let p = customElements.get("partial-panel-resolver")?.prototype; p; p = Object.getPrototypeOf(p)) {
      if (Object.prototype.hasOwnProperty.call(p, "createLoadingScreen")) base = p;
    }
    wrapAppend(base, () => true);
  });
  // Dashboard views: hui-root puts the (cached) hui-view into hui-view-container, and a
  // hui-view appends its layout element once its config (or strategy) is ready.
  customElements.whenDefined("hui-view-container").then(() => {
    wrapAppend(customElements.get("hui-view-container")?.prototype, (_, node) => node.localName === "hui-view");
  });
  customElements.whenDefined("hui-view").then(() => {
    wrapAppend(customElements.get("hui-view")?.prototype, () => true);
  });

  // 6) Layout glides. Cards (hui-card) and badges live in the shadow roots of these hosts.
  const FLOW_HOSTS = new Set(["hui-grid-section", "hui-masonry-view", "hui-sidebar-view", "hui-view-header", "hui-view-badges"]);
  const ITEMS = "hui-card, hui-badge";
  // A view that (re)appears builds up for a while (masonry places cards one by one, slow
  // cards load late). Shifts are only recorded until it has been quiet for QUIET ms, at
  // least SETTLE ms after it appeared and at most SETTLE_MAX ms.
  const SETTLE = 450;
  const QUIET = 300;
  const SETTLE_MAX = 2500;
  const flowRoots = new Set();
  const rootState = new WeakMap(); // shadow root → { connected, since, changed }
  const places = new WeakMap(); // item → { x, y, w, h } layout box in page coordinates
  const glides = new Map(); // item → running glide animation
  const viewportWidth = () => document.documentElement.clientWidth;
  let lastWidth = viewportWidth();
  let checkQueued = false;
  // Sticky parts move with scrolling: while the page scrolls, only record, and record once
  // more when it comes to rest.
  let scrolling = 0;
  window.addEventListener(
    "scroll",
    () => {
      clearTimeout(scrolling);
      scrolling = setTimeout(() => {
        scrolling = 0;
        check();
      }, 120);
    },
    { passive: true }
  );

  const editing = (host) => {
    for (let n = host; n; n = parentOf(n)) {
      if (n.localName === "hui-view" || n.localName === "hui-root") return Boolean(n.lovelace?.editMode);
    }
    return false;
  };
  const moving = (el) => {
    const parent = el.parentElement;
    if (!parent || getComputedStyle(el).display !== "inline") return el;
    return parent.querySelectorAll(ITEMS).length === 1 ? parent : el;
  };
  const currentShift = (el) => {
    if (!glides.has(el)) return [0, 0];
    const t = getComputedStyle(el).translate;
    if (!t || t === "none") return [0, 0];
    const [x, y = "0"] = t.split(" ");
    return [parseFloat(x) || 0, parseFloat(y) || 0];
  };
  const glide = (el, dx, dy) => {
    glides.get(el)?.cancel();
    const anim = el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], {
      duration: token("--rf-dur-shift", 320),
      easing: curve("--rf-ease-out", "ease-out"),
    });
    glides.set(el, anim);
    const end = () => glides.get(el) === anim && glides.delete(el);
    anim.finished.then(end, end);
  };
  const appear = (el) => {
    el.animate([{ opacity: 0, scale: 0.98 }, { opacity: 1, scale: 1 }], {
      duration: token("--rf-dur-appear", 260),
      easing: curve("--rf-ease-out", "ease-out"),
    });
  };

  const sizes = new ResizeObserver(() => check());
  const mutations = new MutationObserver(() => queueCheck());
  const queueCheck = () => {
    if (checkQueued) return;
    checkQueued = true;
    requestAnimationFrame(() => {
      checkQueued = false;
      check();
    });
  };

  // Runs after layout and before paint (ResizeObserver callback or animation frame), so a
  // moved card is put back at its old place before the new layout is ever shown.
  function check() {
    const now = performance.now();
    const resized = viewportWidth() !== lastWidth; // also a scrollbar appearing
    lastWidth = viewportWidth();
    const allowed = !resized && !scrolling && motionOk();
    const sx = window.scrollX;
    const sy = window.scrollY;
    for (const sr of flowRoots) {
      const host = sr.host;
      const state = rootState.get(sr);
      if (!host.isConnected) {
        state.connected = false;
        continue;
      }
      if (!state.connected) {
        state.connected = true;
        state.since = now;
        state.changed = now;
        sizes.observe(host);
      }
      const age = now - state.since;
      const settled = age > SETTLE_MAX || (age > SETTLE && now - state.changed > QUIET);
      const animate = allowed && settled && !editing(host);
      for (const el of sr.querySelectorAll(ITEMS)) {
        if (el.parentElement?.closest(ITEMS)) continue; // nested (badge in a filter badge)
        // hui-card is inline inside the sections grid; its wrapper (the grid item) is what
        // can move. A hidden card (display: none) is measured as zero.
        const target = moving(el);
        if (!places.has(el)) sizes.observe(target);
        const r = target.getBoundingClientRect();
        const [tx, ty] = currentShift(target);
        const box = { x: r.left - tx + sx, y: r.top - ty + sy, w: r.width, h: r.height };
        const prev = places.get(el);
        places.set(el, box);
        if (!settled && (!prev || prev.x !== box.x || prev.y !== box.y || prev.h !== box.h)) state.changed = now;
        if (!animate || !box.w || !box.h) continue;
        if (!prev || !prev.w || !prev.h) {
          if (prev) appear(target); // was hidden (condition), now shown
          continue;
        }
        const dx = prev.x - box.x;
        const dy = prev.y - box.y;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        // Long jumps (a card moving to another masonry column) would sweep across the
        // page: those just fade in at their new place.
        if (Math.hypot(dx + tx, dy + ty) > token("--rf-shift-max", 360)) appear(target);
        else glide(target, dx + tx, dy + ty);
      }
    }
  }

  window.__interiorFlow = { roots: flowRoots, check }; // for inspection in the console
  const trackFlow = (sr) => {
    if (flowRoots.has(sr) || !FLOW_HOSTS.has(sr.host?.localName)) return;
    flowRoots.add(sr);
    rootState.set(sr, { connected: false, since: 0, changed: 0 });
    mutations.observe(sr, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    queueCheck();
  };

  const desc = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "adoptedStyleSheets");
  if (desc && desc.set) {
    const withSheet = (list) => [...list.filter((s) => s !== sheet), sheet];
    Object.defineProperty(ShadowRoot.prototype, "adoptedStyleSheets", {
      configurable: true,
      enumerable: desc.enumerable,
      get: desc.get,
      set(list) {
        try {
          desc.set.call(this, withSheet(Array.from(list)));
        } catch (e) {
          desc.set.call(this, list);
        }
        try {
          trackFlow(this);
        } catch (e) {
          // Layout glides are optional.
        }
      },
    });
    const walk = (node) => {
      for (const el of node.querySelectorAll("*")) {
        const sr = el.shadowRoot;
        if (!sr) continue;
        sr.adoptedStyleSheets = sr.adoptedStyleSheets; // setter appends the sheet
        walk(sr);
      }
    };
    walk(document);
  }

  // ── 3) Light/dark crossfade ──
  if (typeof document.startViewTransition !== "function") return;

  const style = root.style;
  const setProp = style.setProperty.bind(style);
  const removeProp = style.removeProperty.bind(style);
  // Variables whose change means "the page looks different": a crossfade is worth it.
  const LOOK = ["--rf-bg", "--rf-surface", "--rf-text", "--primary-background-color", "--card-background-color", "--primary-text-color"];
  let queue = null;

  const applyQueued = (list) => {
    for (const [name, value, prio] of list) {
      if (value === null || value === undefined || value === "") removeProp(name);
      else setProp(name, value, prio);
    }
  };

  // What HA does right after applying a theme, redone with the new values in place.
  const followUp = () => {
    const cs = getComputedStyle(root);
    const bg = cs.getPropertyValue("--primary-background-color");
    if (bg) root.style.backgroundColor = bg;
    const meta = document.querySelector("meta[name=theme-color]");
    if (meta) {
      const c = cs.getPropertyValue("--app-theme-color").trim() || meta.getAttribute("default-content");
      if (c) meta.setAttribute("content", c);
    }
    try {
      document.querySelector("home-assistant")?.hass?.auth?.external?.fireMessage({ type: "theme-update" });
    } catch (e) {
      // Not in the companion app.
    }
  };

  const flush = () => {
    const list = queue;
    queue = null;
    if (!list || !list.length) return;

    // Crossfade only for a real change of the look, when the page is already painted.
    const before = LOOK.map((n) => style.getPropertyValue(n).trim());
    const changes = list.some(([name, value]) => {
      const i = LOOK.indexOf(name);
      return i >= 0 && before[i] !== "" && before[i] !== String(value ?? "").trim();
    });
    if (!changes || calm.matches || document.visibilityState !== "visible") {
      applyQueued(list);
      if (changes || list.some(([n]) => n === "--primary-background-color" || n === "--app-theme-color")) followUp();
      return;
    }

    let done = false;
    const update = () => {
      if (done) return;
      done = true;
      applyQueued(list);
      followUp();
    };
    try {
      root.classList.add("rf-theme-fade");
      const vt = document.startViewTransition(update);
      const end = () => root.classList.remove("rf-theme-fade");
      vt.finished.then(end, end);
      vt.ready.catch(() => {});
      vt.updateCallbackDone.catch(() => {});
      setTimeout(update, 1000); // safety net if the transition never calls back
    } catch (e) {
      root.classList.remove("rf-theme-fade");
      update();
    }
  };

  const enqueue = (entry) => {
    if (!queue) {
      queue = [];
      queueMicrotask(flush);
    }
    queue.push(entry);
  };

  // Only custom properties go through the queue; everything else is written at once.
  style.setProperty = function (name, value, priority) {
    if (typeof name === "string" && name.startsWith("--")) {
      enqueue([name, value, priority || ""]);
      return;
    }
    if (queue) flush();
    setProp(name, value, priority);
  };
  style.removeProperty = function (name) {
    if (typeof name === "string" && name.startsWith("--")) {
      const old = style.getPropertyValue(name);
      enqueue([name, null, ""]);
      return old;
    }
    if (queue) flush();
    return removeProp(name);
  };
})();
