// Interior: rooms glow where life is happening.
//
// When lights are on in an area, its area card picks up a faint warm wash that
// spreads from the room icon, like light from a window at dusk. A heading whose title is
// an area's name (“Living Room”, as in the Areas dashboard or hand-built room sections)
// gets the same wash behind its title. While a thermostat in the area is actually
// heating or cooling (hvac_action, not merely the mode), the card gets a soft warm or
// cool edge along its bottom; a heading gets a fine line under its title.
//
//   rf-ambient = "light"   on hui-area-card / hui-heading-card while a light is on
//   rf-climate = "heat" | "cool"
//   --rf-ambient-level      0.55 … 1, follows the brightest light (a dim lamp washes less)
//   --rf-ambient-x / -y     where the light comes from (icon center, title start)
//
// Which entities belong to an area: entity area, else its device's area (as HA does);
// hidden entities, config/diagnostic entities and the card's exclude_entities don't count.
//
// The look lives here, in a small stylesheet added to each card's shadow root, so it is
// there before the first paint (card-mod applies its styles only after the card has
// rendered). Color and strength come from the theme (rf-ambient-*); without an Interior
// theme the strengths are 0 and nothing shows. Tiles are untouched: their own glow is
// interior-glow.js. Loaded as /local/interior-ambient.js via frontend → extra_module_url.
(() => {
  if (window.__interiorAmbient) return;
  window.__interiorAmbient = true;

  const LIGHT = "rf-ambient";
  const CLIMATE = "rf-climate";
  const READY = "rf-ambient-ready"; // set after the first paint: no fade-in on page load
  const HVAC = { heating: "heat", preheating: "heat", cooling: "cool" };
  const MIN_LEVEL = 0.55;
  const HEADING_BLEED = 24; // px the heading wash reaches left of the card
  const HEADING_BLEED_Y = 14; // … and above and below it

  // Shared look for both cards. Two layers under the content (isolation + z-index -1):
  // ::after the wash, ::before the edge. Both are always there and only fade, so
  // switching off is as soft as switching on.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    :host([${LIGHT}]), :host([${CLIMATE}]) { --rf-ambient-on: 1; }
    :host ha-card {
      isolation: isolate;
    }
    :host ha-card::after,
    :host ha-card::before {
      content: "";
      position: absolute;
      inset: 0;
      z-index: -1;
      border-radius: inherit;
      corner-shape: inherit;
      pointer-events: none;
      opacity: 0;
    }
    :host([${READY}]) ha-card::after,
    :host([${READY}]) ha-card::before {
      transition: opacity var(--rf-dur-ambient, 900ms) var(--rf-ease-inout, var(--rf-ease, ease));
    }
    :host ha-card::after {
      --_c: var(--rf-ambient-light, transparent);
      --_w: var(--rf-ambient-wash, 0%);
      /* plus-lighter adds the light instead of tinting the surface toward amber,
         which on translucent or green-tinged cards would read as khaki */
      mix-blend-mode: var(--rf-ambient-blend, normal);
      background: radial-gradient(
        var(--rf-ambient-spread, 130% 150%) at var(--rf-ambient-x, 24px) var(--rf-ambient-y, 50%),
        color-mix(in oklab, var(--_c) calc(var(--_w) * var(--rf-ambient-level, 1)), transparent),
        color-mix(in oklab, var(--_c) calc(var(--_w) * var(--rf-ambient-level, 1) * 0.4), transparent) 45%,
        transparent 85%);
    }
    :host([${LIGHT}]) ha-card::after { opacity: 1; }
    /* The room icon itself takes the light's color, like a lit window. Not when the
       card has its own color (color: in the card). */
    :host([${LIGHT}]) ha-card:not([style*="--tile-color"]) ha-tile-icon {
      --tile-icon-color: var(--rf-ambient-icon, var(--tile-color));
    }

    /* Climate: soft light rising from the bottom edge, plus a fine line on the edge itself */
    :host ha-card::before {
      --_e: var(--rf-ambient-heat, transparent);
      box-shadow:
        inset 0 -1.5px 0 0 color-mix(in oklab, var(--_e) var(--rf-ambient-edge-line, 0%), transparent),
        inset 0 -18px 22px -18px color-mix(in oklab, var(--_e) var(--rf-ambient-edge, 0%), transparent);
    }
    :host([${CLIMATE}="cool"]) ha-card::before { --_e: var(--rf-ambient-cool, transparent); }
    :host([${CLIMATE}]) ha-card::before { opacity: 1; }

    /* Heading: no surface of its own, it sits on the wall. The wash is a soft oval of
       light behind the title, sized to the title (closest-side) and reaching beyond the
       card on every side, so it fades out fully and never shows a box edge. The edge is
       a hairline under the title that fades out to the right. */
    :host(hui-heading-card) ha-card { position: relative; overflow: visible; }
    :host(hui-heading-card) ha-card::after {
      inset: calc(-1 * ${HEADING_BLEED_Y}px) 0 calc(-1 * ${HEADING_BLEED_Y}px) calc(-1 * ${HEADING_BLEED}px);
      border-radius: 0;
      --rf-ambient-spread: closest-side;
      --_w: var(--rf-ambient-heading-wash, var(--rf-ambient-wash, 0%));
    }
    :host(hui-heading-card) ha-card::before {
      inset: auto 0 -3px var(--ha-space-1, 4px);
      height: 1.5px;
      border-radius: 0;
      box-shadow: none;
      background: linear-gradient(to right,
        color-mix(in oklab, var(--_e) var(--rf-ambient-edge-line, 0%), transparent),
        transparent 60%);
    }

    @media (prefers-reduced-motion: reduce) {
      :host([${READY}]) ha-card::after,
      :host([${READY}]) ha-card::before { transition: none; }
    }
  `);

  // ── Which lights and thermostats belong to which area ──
  // Rebuilt only when HA's registries change (new objects), not on every state update.
  let indexFor = { entities: null, devices: null, index: null };
  const areaIndex = (hass) => {
    if (indexFor.entities === hass.entities && indexFor.devices === hass.devices) return indexFor.index;
    const index = new Map(); // area_id → { lights: [], climates: [] }
    for (const [id, entry] of Object.entries(hass.entities || {})) {
      const domain = id.split(".")[0];
      if (domain !== "light" && domain !== "climate") continue;
      if (entry.hidden || entry.entity_category) continue;
      const area = entry.area_id || (entry.device_id && hass.devices?.[entry.device_id]?.area_id);
      if (!area) continue;
      if (!index.has(area)) index.set(area, { lights: [], climates: [] });
      index.get(area)[domain === "light" ? "lights" : "climates"].push(id);
    }
    indexFor = { entities: hass.entities, devices: hass.devices, index };
    return index;
  };

  // Area of a heading: its title equals an area's name (ignoring case and spaces).
  let namesFor = { areas: null, names: null };
  const areaByName = (hass, title) => {
    if (!title || typeof title !== "string") return undefined;
    if (namesFor.areas !== hass.areas) {
      const names = new Map();
      for (const a of Object.values(hass.areas || {}))
        if (a.name) names.set(a.name.trim().toLocaleLowerCase(), a.area_id);
      namesFor = { areas: hass.areas, names };
    }
    return namesFor.names.get(title.trim().toLocaleLowerCase());
  };

  const ambientFor = (hass, areaId, exclude) => {
    const entry = areaId && areaIndex(hass).get(areaId);
    if (!entry) return {};
    let level;
    for (const id of entry.lights) {
      if (exclude && exclude.includes(id)) continue;
      const s = hass.states[id];
      if (!s || s.state !== "on") continue;
      const b = Number(s.attributes.brightness);
      const l = Number.isFinite(b) && b > 0 ? MIN_LEVEL + (1 - MIN_LEVEL) * (b / 255) : 1;
      level = Math.max(level || 0, l);
    }
    let climate;
    for (const id of entry.climates) {
      if (exclude && exclude.includes(id)) continue;
      const mode = HVAC[hass.states[id]?.attributes.hvac_action];
      if (mode === "heat") { climate = "heat"; break; } // heating wins over cooling
      if (mode) climate = mode;
    }
    return { level, climate };
  };

  const setAttr = (el, name, value) => {
    if (value) {
      if (el.getAttribute(name) !== value) el.setAttribute(name, value);
    } else if (el.hasAttribute(name)) el.removeAttribute(name);
  };

  // Where the light comes from. Area card: icon center, as a share of the card so
  // resizing keeps it in place. Heading: horizontal center of the title, in px from the
  // top left of the wash layer (which reaches HEADING_BLEED px past the card).
  const origin = (card, haCard) => {
    const isArea = card.localName === "hui-area-card";
    const src = isArea ? haCard.querySelector("ha-tile-icon") : haCard.querySelector(".content");
    if (!src) return;
    const a = src.getBoundingClientRect();
    const b = haCard.getBoundingClientRect();
    if (!a.width || !b.width || !b.height) return; // not laid out yet
    if (isArea) {
      const x = ((a.left + a.width / 2 - b.left) / b.width) * 100;
      const y = ((a.top + a.height / 2 - b.top) / b.height) * 100;
      card.style.setProperty("--rf-ambient-x", `${x.toFixed(1)}%`);
      card.style.setProperty("--rf-ambient-y", `${y.toFixed(1)}%`);
    } else {
      const x = a.left + a.width / 2 - b.left + HEADING_BLEED;
      const y = a.top + a.height / 2 - b.top + HEADING_BLEED_Y;
      card.style.setProperty("--rf-ambient-x", `${Math.round(x)}px`);
      card.style.setProperty("--rf-ambient-y", `${Math.round(y)}px`);
    }
  };

  // Recompute the origin once the card is laid out and whenever its size changes
  // (column count, window width). Only cards that ever lit up are observed.
  const resized = new ResizeObserver((entries) => {
    for (const e of entries) {
      const card = e.target.getRootNode().host;
      if (card) origin(card, e.target);
    }
  });
  const observed = new WeakSet();

  const adopt = (card) => {
    const root = card.shadowRoot;
    if (!root || !("adoptedStyleSheets" in root)) return false;
    if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return true;
  };

  const apply = (card) => {
    const config = card._config;
    const hass = card.hass;
    if (!config || !hass || !hass.entities) return;
    const areaId = card.localName === "hui-area-card" ? config.area : areaByName(hass, config.heading);
    const { level, climate } = areaId ? ambientFor(hass, areaId, config.exclude_entities) : {};
    if (!level && !climate && !card.hasAttribute(LIGHT) && !card.hasAttribute(CLIMATE)) return;
    if (!adopt(card)) return;
    const haCard = card.shadowRoot.querySelector("ha-card");
    if (level) card.style.setProperty("--rf-ambient-level", level.toFixed(2));
    if (haCard && !observed.has(haCard)) {
      observed.add(haCard);
      resized.observe(haCard);
    }
    if ((level || climate) && haCard) origin(card, haCard);
    setAttr(card, LIGHT, level ? "light" : undefined);
    setAttr(card, CLIMATE, climate);
    // First appearance is instant; later changes fade.
    if (!card.hasAttribute(READY)) requestAnimationFrame(() => requestAnimationFrame(() => card.setAttribute(READY, "")));
  };

  const hook = (tag) =>
    customElements.whenDefined(tag).then(() => {
      const proto = customElements.get(tag).prototype;
      const original = proto.updated;
      proto.updated = function (changed) {
        if (original) original.call(this, changed);
        try {
          apply(this);
        } catch (e) {
          // HA internals changed: then the card simply stays as HA draws it.
        }
      };
      // Cards that were already rendered before this module arrived.
      const walk = (root) => {
        for (const el of root.querySelectorAll("*")) {
          if (el.localName === tag) apply(el);
          if (el.shadowRoot) walk(el.shadowRoot);
        }
      };
      walk(document);
    });

  hook("hui-area-card");
  hook("hui-heading-card");
})();
