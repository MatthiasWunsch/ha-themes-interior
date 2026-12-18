// Interior: bold page title in the top bar (“Overview” on dashboards, “Settings”, “History”, …).
//
// HA sets the toolbar to --ha-font-weight-normal and the title inherits it. There is no
// theme variable for the title alone, and changing --ha-font-weight-normal would make all
// text bold. The title sits in a different shadow root per page type (hui-root,
// hass-subpage, hass-tabs-subpage, ha-top-app-bar-fixed, …), so a plain stylesheet
// can't reach it and card-mod's theme keys don't cover these elements.
//
// Fix: one small stylesheet is added to every shadow root. Lit assigns its styles via
// shadowRoot.adoptedStyleSheets = [...]; the patched setter appends ours to that list,
// so it also lands in pages loaded later. Roots that already exist are walked once.
// The weight comes from the theme (--rf-title-weight); without an Interior theme HA's
// normal weight stays.
//
// The same sheet also restyles the media control card (hui-media-control-card). This used
// to live in the card-mod layer, but card-mod applies its styles only after the card's
// first paint, so the card flashed HA's accent block with white text for about a second
// and then faded (HA's 0.8 s transitions) to the Interior look. Here the rules are in place
// before the first paint. Every value comes from a theme variable (rf-media-*) with HA's
// own value as fallback, so other themes look as before (off cards with cover art: white
// text instead of the cover's text color).
//
// It also retints the off/inactive bars of the history timeline (rf-timeline-inactive),
// which HA draws in --state-inactive-color, the same variable as idle icons.
//
// And it colors the group header rows of data tables (settings lists grouped by category,
// device, …), which HA paints in --primary-background-color with no variable of their own
// (rf-table-group-bg), and gives the column header row its own background (rf-table-head-bg).
//
// Finally the rarely seen surfaces that HA styles with fixed values rather than theme
// variables: toasts (rf-toast-*), alerts and the error/warning cards of broken dashboard
// cards (rf-status-*), and the "unavailable" badge on tiles (rf-badge-warning*).
// Loaded as /local/interior-titles.js via frontend → extra_module_url.
(() => {
  if (window.__interiorTitles) return;
  window.__interiorTitles = true;

  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    .main-title,
    [main-title],
    :host(ha-top-app-bar-fixed) .title,
    :host(ha-two-pane-top-app-bar-fixed) .title {
      font-weight: var(--rf-title-weight, var(--ha-font-weight-normal, 400));
    }

    /* Media control card, off/idle/unavailable or without cover art: hide the colored
       block and the watermark, so the card's own surface shows; no gray filter. */
    :host(hui-media-control-card) .background.off > .color-block,
    :host(hui-media-control-card) .background.no-image > .color-block,
    :host(hui-media-control-card) .background.off:not(.unavailable) > .no-img,
    :host(hui-media-control-card) .background.no-image:not(.unavailable) > .no-img {
      opacity: var(--rf-media-plain-opacity, 1);
    }
    :host(hui-media-control-card) .background.off {
      filter: var(--rf-media-off-filter, grayscale(1));
    }
    /* With cover art, until HA has extracted its colors (or if that fails): the card's
       surface instead of the accent color. HA writes the colors as "background-color:#…;"
       and leaves "background-color:;" while there are none. */
    :host(hui-media-control-card) .background:not(.off) > .color-block[style^="background-color:;"],
    :host(hui-media-control-card) .background:not(.off) > .image:not([style*="background-color"]) {
      background-color: var(--rf-media-pending-bg, var(--primary-color));
    }
    /* Stopped/idle with an image but nothing to show (no title, no artist): the image is
       a placeholder or brand logo, e.g. the black WiiM logo a stopped WiiM/LinkPlay
       player reports. HA counts idle as active, so the card has no .off class and gets
       filled with the colors extracted from that logo (pure black). Treat it like a card
       without cover art: hide color block, image and gradient, use the plain-card text. */
    :host(hui-media-control-card) ha-card:not(:has(.media-info)) .background:not(.off):not(.no-image) > :is(.color-block, .image, .color-gradient) {
      opacity: var(--rf-media-plain-opacity, 1);
    }
    :host(hui-media-control-card) ha-card:not(:has(.media-info)) .player:not(.off):not(.no-image) {
      color: var(--rf-media-text, var(--text-primary-color)) !important;
    }
    :host(hui-media-control-card) ha-card:not(:has(.media-info)) .player:not(.off):not(.no-image) .icon-name ha-state-icon {
      color: var(--rf-media-icon-on, currentColor);
    }
    /* Text and icon on the plain card. !important beats the cover's text color that HA
       sets inline (still there when a player with cover art is switched off). */
    :host(hui-media-control-card) .player.off,
    :host(hui-media-control-card) .player.no-image {
      color: var(--rf-media-text, var(--text-primary-color)) !important;
    }
    :host(hui-media-control-card) .player:not(.off):not(.no-image)[style^="color:;"] {
      color: var(--rf-media-text, var(--text-primary-color));
    }
    :host(hui-media-control-card) .player.off .icon-name ha-state-icon {
      color: var(--rf-media-icon-off, currentColor);
    }
    :host(hui-media-control-card) .player.no-image:not(.off) .icon-name ha-state-icon,
    :host(hui-media-control-card) .player:not(.off):not(.no-image)[style^="color:;"] .icon-name ha-state-icon {
      color: var(--rf-media-icon-on, currentColor);
    }
    /* Icon in a chip and name weight as on tiles, so the card reads as part of the
       same family next to them. The chip takes the icon's color at low opacity. */
    :host(hui-media-control-card) .icon-name ha-state-icon {
      box-sizing: content-box;
      padding: var(--rf-media-chip-padding, 0 8px 0 0);
      margin-inline-end: var(--rf-media-chip-gap, 0);
      border-radius: var(--rf-media-chip-radius, 0);
      background-color: var(--rf-media-chip-bg, transparent);
    }
    :host(hui-media-control-card) .icon-name > div {
      font-weight: var(--rf-media-name-weight, inherit);
    }

    /* History timeline: bar color of off/inactive states (Clear, Closed, Off, …). HA reads
       --state-inactive-color from this element's computed style, so overriding it here
       changes only the timeline, not idle icons. Needs a hex value (HA picks the label
       color from its luminance). Without rf-timeline-inactive: the theme's idle color,
       else HA's default grey. */
    :host(state-history-chart-timeline) {
      --state-inactive-color: var(--rf-timeline-inactive, var(--rf-icon-idle, var(--grey-color)));
    }

    /* Data tables: group header rows ("Installed", category or device names) and the copy
       that sticks to the top while scrolling. HA uses the page background for both, and
       --ha-data-table-background would also recolor the whole table. Without
       rf-table-group-bg: HA's own value. */
    :host(ha-data-table) .mdc-data-table__row:has(.group-header),
    :host(ha-data-table) .sticky-group-header {
      background: var(--rf-table-group-bg, var(--ha-data-table-background, var(--primary-background-color)));
    }
    /* Column header row (Name | Area | …): HA gives it no background of its own, so it
       shows the table background like the rows. rf-table-head-bg lets it join the toolbar
       above instead. Without the token: transparent, HA's look. */
    :host(ha-data-table) .mdc-data-table__header-row {
      background: var(--rf-table-head-bg, transparent);
    }

    /* Toasts ("Saved", "Undo"): HA paints them in its neutral grey (--ha-color-neutral-10)
       in every mode. Here they take a surface from the theme, a hairline and its own
       action color (the plain button would otherwise use the page's primary color, which
       can be too dark on the toast). Without rf-toast-*: HA's values. */
    :host(ha-toast) .toast {
      background-color: var(--rf-toast-bg, var(--ha-color-neutral-10));
      color: var(--rf-toast-text, var(--ha-color-on-neutral-loud));
      border: var(--rf-toast-border, none);
      border-radius: var(--rf-toast-radius, var(--ha-border-radius-sm));
    }
    :host(ha-toast) .supporting-text {
      color: var(--rf-toast-text-2, var(--ha-color-neutral-70));
    }
    :host(ha-toast) .actions {
      color: var(--rf-toast-text, var(--ha-color-on-neutral-loud));
    }
    :host(notification-manager) ha-toast > ha-button {
      --wa-color-on-normal: var(--rf-toast-action, var(--wa-color-brand-on-normal));
    }

    /* Alerts (ha-alert: settings pages, dialogs, markdown) and the warning/error cards
       that replace a broken dashboard card ("Entity not found", "Configuration error").
       HA tints them with the status color at 12% and no edge. On translucent or tinted
       cards that tint turns muddy, so the theme can lower it (rf-status-tint) and add a
       thin edge in the status color instead (rf-status-border-alpha). */
    :host(ha-alert) .issue-type.info { --rf-status-color: var(--info-color); }
    :host(ha-alert) .issue-type.warning { --rf-status-color: var(--warning-color); }
    :host(ha-alert) .issue-type.error { --rf-status-color: var(--error-color); }
    :host(ha-alert) .issue-type.success { --rf-status-color: var(--success-color); }
    :host(ha-alert) .issue-type::after {
      opacity: var(--rf-status-tint, 0.12);
      border-radius: var(--rf-alert-radius, var(--ha-border-radius-sm));
    }
    :host(ha-alert) .issue-type::before {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
      border-radius: var(--rf-alert-radius, var(--ha-border-radius-sm));
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--rf-status-color) var(--rf-status-border-alpha, 0%), transparent);
    }
    :host(hui-error-card) ha-card.warning { --rf-status-color: var(--warning-color); }
    :host(hui-error-card) ha-card.error { --rf-status-color: var(--error-color); }
    :host(hui-error-card) ha-card {
      border-width: var(--rf-status-border-width, 0);
      border-color: color-mix(in srgb, var(--rf-status-color) var(--rf-status-border-alpha, 0%), transparent);
    }
    :host(hui-error-card) ha-card::after {
      opacity: var(--rf-status-tint, 0.12);
      border-radius: inherit;
      corner-shape: inherit; /* squircle cards: the tint follows the same corner */
    }

    /* Tiles: the "unavailable" badge (and the alert badge of area tiles) is HA's fixed
       orange with a white glyph. !important beats HA's inline style. */
    ha-tile-badge[style*="--orange-color"],
    ha-tile-badge.alert-badge {
      --tile-badge-background-color: var(--rf-badge-warning, var(--orange-color)) !important;
      --tile-badge-icon-color: var(--rf-badge-warning-icon, var(--white-color));
    }
  `);

  const desc = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "adoptedStyleSheets");
  if (!desc || !desc.set) return; // Browser without adoptedStyleSheets: titles stay normal.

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
      sr.adoptedStyleSheets = sr.adoptedStyleSheets; // setter appends the sheet
      walk(sr);
    }
  };
  walk(document);
})();
