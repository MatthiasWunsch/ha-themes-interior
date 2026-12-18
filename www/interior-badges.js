// Interior: badge shadows in a horizontally scrolling badge row.
//
// With “badges_wrap: scroll” HA puts the badges into a container with overflow: auto
// (plus a fade mask at the edges). Both clip everything outside the container's box,
// so the bottom half of the badge shadows gets cut off flat.
//
// Fix: the scroll container gets vertical padding (room for the shadow) and the same
// negative margin, so the layout doesn't move by a single pixel. The extra strip lies
// over the gap next to the row; pointer-events: none on the container keeps it from
// catching clicks there, the badges themselves stay clickable and draggable.
//
// Why a script? The container sits in the shadow root of hui-view-header, which
// card-mod's theme keys (card-mod-card, card-mod-view, …) can't reach with plain CSS.
// The size comes from the theme (--rf-badge-bleed); without an Interior theme it is 0
// and nothing changes.
// Loaded as /local/interior-badges.js via frontend → extra_module_url.
(() => {
  if (window.__interiorBadges) return;
  window.__interiorBadges = true;

  const sheet = new CSSStyleSheet();
  // Doubled class: beats HA's “.layout.responsive.has-heading .badges.scroll { padding: 0 }”.
  sheet.replaceSync(`
    .container:not(.edit-mode) .layout .badges.badges.scroll {
      padding-block: var(--rf-badge-bleed, 0px);
      margin-block: calc(-1 * var(--rf-badge-bleed, 0px));
      pointer-events: none;
    }
    .container:not(.edit-mode) .layout .badges.badges.scroll > * {
      pointer-events: auto;
    }
  `);

  const adopt = (el) => {
    const root = el.shadowRoot;
    if (root && !root.adoptedStyleSheets.includes(sheet))
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
  };

  const walk = (root) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.localName === "hui-view-header") adopt(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };

  customElements.whenDefined("hui-view-header").then(() => {
    const proto = customElements.get("hui-view-header").prototype;
    const original = proto.updated;
    proto.updated = function (changed) {
      if (original) original.call(this, changed);
      try {
        adopt(this);
      } catch (e) {
        // Internals changed (HA update): shadows stay clipped, nothing breaks.
      }
    };
    walk(document);
  });
})();
