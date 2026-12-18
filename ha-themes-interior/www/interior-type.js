// Interior: typography pass. Three things HA's theme variables can't do on their own:
//
// 1. Tabular figures everywhere. Geist (like most UI fonts) has proportional digits by
//    default: a "1" is barely more than half as wide as a "0", so a reading that ticks from
//    19.9 to 21.1 shifts sideways and columns of values don't line up. font-variant-numeric
//    inherits through shadow roots, so setting it once on <html> reaches every card.
//    Value from the theme (rf-numeric); without an Interior theme: normal.
//
// 2. Thermostat units. The big number of thermostats and humidifiers (ha-big-number)
//    sets its unit and decimals in the same bold weight as the number. The stylesheet
//    below sets them lighter (rf-unit-weight, -opacity) so the reading itself leads.
//    Units elsewhere (tiles, badges, rows) are left as HA renders them.
//
// 3. A tighter type scale. Font sizes, weights and letter spacing of tiles and heading
//    cards are plain theme variables (see the theme files). Card headers, the top bar
//    title and markdown headings have none; the stylesheet below (added to every shadow
//    root, as in interior-titles.js) gives them letter spacing and weight from rf-track-*
//    and rf-card-header-weight.
//
// Every rule reads a theme variable with HA's own value as fallback, so other themes look
// as before. Disable for before/after comparisons: window.__interiorType = true before load.
// Loaded as /local/interior-type.js via frontend → extra_module_url.
(() => {
  if (window.__interiorType) return;
  window.__interiorType = true;

  // 1) Tabular figures, inherited by the whole app
  const root = document.createElement("style");
  root.id = "interior-type";
  root.textContent = `html { font-variant-numeric: var(--rf-numeric, normal); }`;
  document.head.appendChild(root);

  // 2) + 3) Stylesheet for every shadow root
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    /* Thermostat, humidifier and more-info big number: lighter unit */
    :host(ha-big-number) .unit {
      font-weight: var(--rf-unit-weight, inherit);
      opacity: var(--rf-unit-opacity, 1);
      letter-spacing: var(--rf-unit-tracking, normal);
    }
    :host(ha-big-number) .decimal {
      font-weight: var(--rf-number-decimal-weight, inherit);
    }
    /* Card headers ("Lights", "Inputs" on entities, glance, … cards). HA: 24px, normal
       weight, -0.012em. The header is slotted into ha-card, so this rule in the card's
       own shadow root beats ha-card's ::slotted() styles. */
    ha-card > .card-header,
    ha-card > h1.card-header {
      font-weight: var(--rf-card-header-weight, var(--ha-font-weight-normal));
      letter-spacing: var(--rf-track-title, -0.012em);
    }
    /* Title of thermostat, humidifier, light card etc. */
    :host(hui-thermostat-card) .title,
    :host(hui-humidifier-card) .title {
      font-weight: var(--rf-card-title-weight, inherit);
      letter-spacing: var(--rf-track-body, normal);
    }

    /* Heading card ("Living Room", "Kitchen" above sections) */
    :host(hui-heading-card) .title {
      letter-spacing: var(--rf-track-heading, normal);
    }

    /* Page title in the top bar */
    .main-title,
    [main-title],
    :host(ha-top-app-bar-fixed) .title,
    :host(ha-two-pane-top-app-bar-fixed) .title {
      letter-spacing: var(--rf-track-title, normal);
    }

    /* Markdown headings ("Good evening" in a view header, dashboard notes) */
    :host(ha-markdown) h1,
    :host(ha-markdown-element) h1,
    ha-markdown-element h1 {
      letter-spacing: var(--rf-track-display, normal);
      font-weight: var(--rf-display-weight, inherit);
    }
    :host(ha-markdown) h2,
    :host(ha-markdown) h3,
    :host(ha-markdown-element) h2,
    :host(ha-markdown-element) h3,
    ha-markdown-element h2,
    ha-markdown-element h3 {
      letter-spacing: var(--rf-track-title, normal);
    }

    /* More-info dialog: entity name above the big value */
    :host(ha-more-info-dialog) .title .main,
    :host(ha-dialog-header) ::slotted([slot="title"]) {
      letter-spacing: var(--rf-track-title, normal);
    }
  `);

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
})();
