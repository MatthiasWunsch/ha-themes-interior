// Interior: which tiles glow in color (tinted background + colored shadow).
//
// Only lights glow in their color; climate devices only while they are actually
// heating or cooling (hvac_action attribute, “call for heat/cold”), not merely when
// the mode is on. All other tiles stay neutral.
//
// Why a script? Neither the domain nor hvac_action is in the tile's DOM: HA colors
// climate tiles by mode (heat, cool, heat_cool), and card-mod-card only sees CSS.
// So the script sets the “rf-glow” attribute on hui-tile-card:
//   light – light (including light groups); the tint comes from “rf-glow-tone”
//           (warm/neutral/cool white or one of eight color families, see toneFor),
//           which the theme maps to its own colors (rf-tone-*)
//   heat  – climate is currently heating (heating, preheating)
//   cool  – climate is currently cooling (cooling)
//   color – tile with its own “on” color (color: in the card), whatever the domain;
//           HA only sets this color while the tile is active.
//   climate-color – climate with its own color, only while heating/cooling.
// Both themes keep light and color tiles on the plain tile fill (only the chip is
// colored); only climate (heat, cool, climate-color) tints the tile.
// The look is defined in the theme (card-mod). Without an Interior theme the attribute changes nothing.
//
// Switching on and off (every tile): tile background and icon chip fill change
// instantly. The chip fill's 180 ms fade is fixed in ha-tile-icon's shadow root, so
// the script adds a small stylesheet there that turns it off (the tile background's
// own transition is turned off in the theme). After a real on ↔ off change (not the
// first render, not unavailable/unknown, e.g. after a restart) the script sets
// “rf-after” = on | off on hui-tile-card and its icon for AFTER_MS: the glyph's color
// change runs in rf-dur-state, and switching on the theme lets the glyph start at
// rf-after-glyph and settle (card-mod).
// Loaded as /local/interior-glow.js via frontend → extra_module_url.
(() => {
  if (window.__interiorGlow) return;
  window.__interiorGlow = true;

  const ATTR = "rf-glow";
  const HVAC = { heating: "heat", preheating: "heat", cooling: "cool" };

  const domainOf = (id) => (id || "").split(".")[0];

  const glowFor = (stateObj) => {
    if (!stateObj) return undefined;
    const domain = domainOf(stateObj.entity_id);
    if (domain === "light") return "light";
    if (domain === "group") {
      const members = stateObj.attributes.entity_id;
      if (Array.isArray(members) && members.length && members.every((m) => domainOf(m) === "light"))
        return "light";
      return undefined;
    }
    if (domain === "climate") return HVAC[stateObj.attributes.hvac_action];
    return undefined;
  };

  // Tone of a light, in coarse steps, so the tile tint doesn't shift with every
  // small change of the light's color. The theme maps each tone to a color
  // (rf-tone-*). White light by color temperature: warm < 4000 K ≤ neutral < 6000 K ≤ cool.
  // Colored light by hue in eight families; very pale colors count as white.
  // No color information (dimmer only, on/off): warm.
  const TONE = "rf-glow-tone";
  const HUES = [
    [15, "red"], [45, "orange"], [70, "yellow"], [160, "green"],
    [200, "cyan"], [250, "blue"], [290, "purple"], [345, "pink"], [360, "red"],
  ];
  const kelvinTone = (k) => (k < 4000 ? "warm" : k < 6000 ? "neutral" : "cool");
  const toneFor = (attrs) => {
    const mode = attrs.color_mode;
    if (mode === "color_temp" && attrs.color_temp_kelvin) return kelvinTone(attrs.color_temp_kelvin);
    const hs = attrs.hs_color;
    if (Array.isArray(hs) && hs.length === 2 && mode !== "brightness" && mode !== "onoff") {
      const [h, sat] = hs;
      if (sat < 20) return attrs.color_temp_kelvin ? kelvinTone(attrs.color_temp_kelvin) : "neutral";
      return HUES.find(([max]) => h < max)[1];
    }
    if (attrs.color_temp_kelvin) return kelvinTone(attrs.color_temp_kelvin);
    return "warm";
  };

  const apply = (card) => {
    const config = card._config || {};
    const stateObj = config.entity && card.hass && card.hass.states[config.entity];
    let glow = glowFor(stateObj);
    if (config.color && stateObj && (domainOf(stateObj.entity_id) !== "climate" || glow))
      glow = domainOf(stateObj.entity_id) === "climate" ? "climate-color" : "color";
    if (glow) {
      if (card.getAttribute(ATTR) !== glow) card.setAttribute(ATTR, glow);
    } else if (card.hasAttribute(ATTR)) {
      card.removeAttribute(ATTR);
    }
    const tone = glow === "light" && stateObj.state === "on" ? toneFor(stateObj.attributes) : null;
    if (tone) {
      if (card.getAttribute(TONE) !== tone) card.setAttribute(TONE, tone);
    } else if (card.hasAttribute(TONE)) {
      card.removeAttribute(TONE);
    }
  };

  // ── On/off ──
  const AFTER = "rf-after";
  const AFTER_MS = 2000; // a little longer than the glyph effect in the theme
  const DEAD = new Set(["unavailable", "unknown"]);
  const seen = new WeakMap(); // card → { active, state, entity }
  const timers = new WeakMap();

  // Stylesheet for the icon chip's shadow root (HA fixes its timing there):
  // the chip fill changes instantly (HA: 180 ms fade), always, hover included;
  // the glyph's color fade is shortened to rf-dur-state right after an on/off change.
  let iconSheet;
  const styleIcon = (icon) => {
    const root = icon.shadowRoot;
    if (!root || !("adoptedStyleSheets" in root)) return;
    if (!iconSheet) {
      iconSheet = new CSSStyleSheet();
      iconSheet.replaceSync(
        `.container.background::before { transition: none; }` +
          `:host([${AFTER}]) .container ::slotted([slot="icon"]),` +
          `:host([${AFTER}]) .container ha-icon,` +
          `:host([${AFTER}]) .container ha-svg-icon {` +
          `transition-duration: var(--rf-dur-state, 180ms); }`
      );
    }
    if (!root.adoptedStyleSheets.includes(iconSheet))
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, iconSheet];
  };

  const after = (card, haCard, kind) => {
    const icon = haCard.querySelector("ha-tile-icon");
    clearTimeout(timers.get(card));
    // Restart the glyph effect if the tile toggles again while it is still running.
    if (card.hasAttribute(AFTER)) {
      card.removeAttribute(AFTER);
      if (icon) icon.removeAttribute(AFTER);
      void haCard.offsetWidth;
    }
    card.setAttribute(AFTER, kind);
    if (icon) icon.setAttribute(AFTER, kind);
    timers.set(
      card,
      setTimeout(() => {
        card.removeAttribute(AFTER);
        if (icon) icon.removeAttribute(AFTER);
      }, AFTER_MS)
    );
  };

  const track = (card) => {
    const haCard = card.shadowRoot && card.shadowRoot.querySelector("ha-card");
    const config = card._config || {};
    const stateObj = config.entity && card.hass && card.hass.states[config.entity];
    if (!haCard || !stateObj) return;
    const icon = haCard.querySelector("ha-tile-icon");
    if (icon) styleIcon(icon);
    const now = {
      active: haCard.classList.contains("active"),
      state: stateObj.state,
    };
    now.entity = stateObj.entity_id;
    const before = seen.get(card);
    seen.set(card, now);
    if (!before || before.entity !== now.entity || before.active === now.active) return;
    if (DEAD.has(before.state) || DEAD.has(now.state)) return;
    after(card, haCard, now.active ? "on" : "off");
  };

  // Update all tiles that are already rendered (including inside shadow roots).
  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.localName === "hui-tile-card") apply(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };

  customElements.whenDefined("hui-tile-card").then(() => {
    const Tile = customElements.get("hui-tile-card");
    const proto = Tile.prototype;
    const original = proto.updated;
    proto.updated = function (changed) {
      if (original) original.call(this, changed);
      try {
        apply(this);
      } catch (e) {
        // Internals changed (HA update): then no glow, the tile stays neutral.
      }
      try {
        track(this);
      } catch (e) {
        // Internals changed (HA update): then no after-effect, HA's own transition stays.
      }
    };
    walk(document);
  });
})();
