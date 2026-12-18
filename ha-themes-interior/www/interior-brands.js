// Interior: integration logos that stay readable on dark cards.
//
// HA shows brand logos (integrations page, integration and device pages, "add
// integration" dialog, …) from /api/brands/integration/<domain>/<file>.png and asks for
// the dark-optimized variant (dark_icon.png, dark_logo.png) only when the theme runs in
// dark mode. Interior Atelier's light mode has dark cards, so HA picks the light-mode
// logos: black or navy wordmarks (Sonos, WiiM, Z-Wave) on dark green.
//
// Three theme-driven steps, each off unless the theme sets its token:
//
//   rf-brand-variant: dark | light
//     Request the dark-optimized (or the normal) file in every mode. HA's brands proxy
//     falls back to the normal file when a brand has no dark variant (dark_icon.png ->
//     icon.png). Unset: HA's choice.
//
//   rf-brand-dark-below: <0..1>
//     After a logo loads, measure the mean luminance of its visible pixels. Below this
//     value the image gets the attribute rf-brand-dark (Z-Wave's navy, which has no dark
//     variant). Logos that come as their own opaque tile (corners filled) are left alone.
//
//   rf-brand-plate / rf-brand-dark-plate / rf-brand-dark-filter (CSS only, below)
//     A plate behind every logo, or only behind dark ones, or a filter for dark ones.
//
// Update entities (update dialog, the updates list in Settings) show the same logo through
// <state-badge> as a CSS background image (entity_picture
// /api/brands/integration/<domain>/icon.png), not as an <img>. Those badges get the same
// variant swap, the attribute rf-brand-dark and the same plate/filter tokens.
//
// Loaded as /local/interior-brands.js via frontend → extra_module_url.
// Disable for before/after shots: window.__interiorBrands = true before load.
(() => {
  if (window.__interiorBrands) return;
  window.__interiorBrands = true;

  const BRAND = /\/api\/brands\/integration\/|brands\.home-assistant\.io\//;
  const imgs = new Set();
  let variant = "";
  let darkBelow = 0;

  const readTheme = () => {
    const cs = getComputedStyle(document.documentElement);
    variant = cs.getPropertyValue("--rf-brand-variant").trim();
    darkBelow = parseFloat(cs.getPropertyValue("--rf-brand-dark-below")) || 0;
  };

  // icon.png -> dark_icon.png, logo@2x.png -> dark_logo@2x.png (and back).
  const rewrite = (src) => {
    if (!src || !BRAND.test(src) || (variant !== "dark" && variant !== "light")) return src;
    return src.replace(/\/(dark_)?((?:icon|logo)(?:@2x)?\.png)/, (m, dark, file) =>
      variant === "dark" ? `/dark_${file}` : `/${file}`
    );
  };

  // ---- Dark-logo detection -------------------------------------------------------------
  const lin = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 24;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const lumCache = new Map(); // src -> { lum, tile }

  const measure = (img) => {
    const key = img.currentSrc || img.src;
    if (lumCache.has(key)) return lumCache.get(key);
    let res = null;
    try {
      ctx.clearRect(0, 0, 24, 24);
      ctx.drawImage(img, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data;
      let sum = 0;
      let w = 0;
      for (let i = 0; i < d.length; i += 4) {
        const a = d[i + 3] / 255;
        if (a < 0.5) continue;
        sum += a * (0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
        w += a;
      }
      const corner = (x, y) => d[(y * 24 + x) * 4 + 3] > 200;
      const tile = corner(1, 1) && corner(22, 1) && corner(1, 22) && corner(22, 22);
      res = { lum: w ? sum / w : 1, tile };
    } catch (e) {
      // Cross-origin image without CORS: can't read it, leave it as is.
    }
    lumCache.set(key, res);
    return res;
  };

  const classify = (img) => {
    if (!img.complete || !img.naturalWidth) return;
    const m = darkBelow ? measure(img) : null;
    const dark = !!(m && !m.tile && m.lum < darkBelow);
    if (dark) img.setAttribute("rf-brand-dark", "");
    else img.removeAttribute("rf-brand-dark");
  };

  const track = (img) => {
    if (imgs.has(img)) return;
    imgs.add(img);
    img.setAttribute("rf-brand", "");
    img.addEventListener("load", () => classify(img));
  };

  // ---- Hook: Lit sets <img src=${…}> through setAttribute -----------------------------
  const setAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (name === "src" && this.tagName === "IMG" && BRAND.test(value)) {
      track(this);
      value = rewrite(value);
    }
    return setAttr.call(this, name, value);
  };

  // ---- state-badge: brand logo as background image ------------------------------------
  // state-badge writes this.style.backgroundImage = url("…") in updated(); we rewrite it
  // right after, before paint. Luminance is measured from a separate Image (same origin).
  const badges = new Set();
  const urlLum = new Map(); // url -> Promise<{lum, tile} | null>
  const measureUrl = (url) => {
    if (!urlLum.has(url)) {
      urlLum.set(
        url,
        new Promise((resolve) => {
          const im = new Image();
          im.crossOrigin = "anonymous";
          im.onload = () => resolve(measure(im));
          im.onerror = () => resolve(null);
          im.src = url;
        })
      );
    }
    return urlLum.get(url);
  };
  const fixBadge = (el) => {
    const bg = el.style.backgroundImage;
    const m = bg && bg.match(/url\("?([^")]+)"?\)/);
    if (!m || !BRAND.test(m[1])) {
      el.removeAttribute("rf-brand");
      el.removeAttribute("rf-brand-dark");
      return;
    }
    badges.add(el);
    el.setAttribute("rf-brand", "");
    const url = rewrite(m[1]);
    if (url !== m[1]) el.style.backgroundImage = `url("${url}")`;
    if (!darkBelow) {
      el.removeAttribute("rf-brand-dark");
      return;
    }
    measureUrl(url).then((r) => {
      if (el.style.backgroundImage.indexOf(url) === -1) return; // changed meanwhile
      if (r && !r.tile && r.lum < darkBelow) el.setAttribute("rf-brand-dark", "");
      else el.removeAttribute("rf-brand-dark");
    });
  };
  customElements.whenDefined("state-badge").then(() => {
    const proto = customElements.get("state-badge").prototype;
    const updated = proto.updated;
    proto.updated = function (...args) {
      if (updated) updated.apply(this, args);
      try {
        fixBadge(this);
      } catch (e) {
        // never break the badge
      }
    };
  });

  // Theme switches: HA writes the theme as inline variables on <html>.
  const refresh = () => {
    const before = variant + "|" + darkBelow;
    readTheme();
    if (before === variant + "|" + darkBelow) return;
    for (const img of imgs) {
      if (!img.isConnected) {
        imgs.delete(img);
        continue;
      }
      const src = img.getAttribute("src");
      const next = rewrite(src);
      if (next !== src) setAttr.call(img, "src", next);
      else classify(img);
    }
  };
  readTheme();
  new MutationObserver(() => {
    refresh();
    for (const b of badges) {
      if (!b.isConnected) badges.delete(b);
      else fixBadge(b);
    }
  }).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["style"],
  });

  // ---- Styles: one sheet appended to every shadow root (as in interior-titles.js) -----
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    img[rf-brand] {
      box-sizing: border-box;
      object-fit: contain;
      background: var(--rf-brand-plate, none);
      padding: var(--rf-brand-plate-pad, 0);
      border-radius: var(--rf-brand-plate-radius, 0);
      corner-shape: var(--rf-brand-plate-corner, round);
    }
    img[rf-brand][rf-brand-dark] {
      background: var(--rf-brand-dark-plate, var(--rf-brand-plate, none));
      padding: var(--rf-brand-dark-pad, var(--rf-brand-plate-pad, 0));
      border-radius: var(--rf-brand-dark-radius, var(--rf-brand-plate-radius, 0));
      filter: var(--rf-brand-dark-filter, none);
    }
    /* state-badge (update entities): the logo is the host's background image. */
    :host(state-badge[rf-brand]) {
      background-color: var(--rf-brand-plate, transparent);
      background-origin: content-box;
      background-clip: border-box;
      background-size: contain;
      background-repeat: no-repeat;
      background-position: center;
      padding: var(--rf-brand-plate-pad, 0);
      border-radius: var(--rf-brand-plate-radius, var(--state-badge-border-radius, 50%));
    }
    :host(state-badge[rf-brand][rf-brand-dark]) {
      background-color: var(--rf-brand-dark-plate, var(--rf-brand-plate, transparent));
      padding: var(--rf-brand-dark-pad, var(--rf-brand-plate-pad, 0));
      border-radius: var(--rf-brand-dark-radius, var(--rf-brand-plate-radius, var(--state-badge-border-radius, 50%)));
      filter: var(--rf-brand-dark-filter, none);
    }
  `);
  const desc = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "adoptedStyleSheets");
  if (!desc || !desc.set) return;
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
    },
  });
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      const sr = el.shadowRoot;
      if (!sr) continue;
      sr.adoptedStyleSheets = sr.adoptedStyleSheets;
      walk(sr);
    }
  };
  walk(document);
})();
