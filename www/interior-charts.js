// Interior: calmer line charts.
// A thinner line and a fill below it that fades out toward the bottom, down to a faint floor.
//
// Only takes effect when an Interior theme is active: all values come from theme variables
// (--rf-chart-*). If none of them is set, every chart stays as Home Assistant intends.
// Loaded as /local/interior-charts.js via frontend → extra_module_url.
//
// Two kinds of charts:
//  1) ECharts (history card, statistics card, history in the more-info dialog): canvas,
//     unreachable by CSS. We hook into ha-chart-base._getSeries() and extend the
//     series options. This is an internal method: if it is gone after an HA update,
//     the module does nothing and the charts look as they would without the theme.
//  2) hui-graph-base (sensor card, trend feature): SVG. We attach a stylesheet
//     to the shadow root. Without the theme the fallbacks = HA defaults apply.
// Plus, because it needs the same technique:
//  3) ha-big-number (big number in thermostat, humidifier, more-info): same
//     weight and tracking as the big value of the sensor card (--rf-number-*).
//
// Load order: modules from extra_module_url can arrive after HA draws the first cards
// (especially with the service worker cache in production and in the app).
// So when hooking in we also handle the elements that are already on the page.
(() => {
  if (window.__interiorCharts) return;
  window.__interiorCharts = true;

  // All elements with a given tag, including inside shadow roots (only once per tag at startup).
  const findAll = (tag, root = document, out = []) => {
    for (const el of root.querySelectorAll("*")) {
      if (el.localName === tag) out.push(el);
      if (el.shadowRoot) findAll(tag, el.shadowRoot, out);
    }
    return out;
  };

  // Attaches a stylesheet to every shadow root of a Lit element: to new ones via
  // createRenderRoot, to already rendered ones directly.
  const adoptSheet = (tag, sheet) => {
    const add = (root) => {
      if (root && "adoptedStyleSheets" in root && !root.adoptedStyleSheets.includes(sheet)) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      }
    };
    customElements.whenDefined(tag).then(() => {
      const proto = customElements.get(tag)?.prototype;
      const original = proto?.createRenderRoot;
      if (typeof original === "function" && !original.__interior) {
        const patched = function (...args) {
          const root = original.apply(this, args);
          add(root);
          return root;
        };
        patched.__interior = true;
        proto.createRenderRoot = patched;
      }
      findAll(tag).forEach((el) => add(el.shadowRoot));
    });
  };

  // ───── 1) ECharts ─────
  const ctx = document.createElement("canvas").getContext("2d");
  const withAlpha = (color, alpha) => {
    if (typeof color !== "string") return undefined;
    ctx.fillStyle = "#000";
    ctx.fillStyle = color; // normalized to #rrggbb or rgba(…)
    const c = ctx.fillStyle;
    let r, g, b;
    if (c.startsWith("#")) {
      r = parseInt(c.slice(1, 3), 16);
      g = parseInt(c.slice(3, 5), 16);
      b = parseInt(c.slice(5, 7), 16);
    } else {
      const m = c.match(/[\d.]+/g);
      if (!m) return undefined;
      [r, g, b] = m.map(Number);
    }
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const num = (style, name) => {
    const v = parseFloat(style.getPropertyValue(name));
    return Number.isFinite(v) ? v : undefined;
  };

  const isLine = (s) => s && s.type === "line";
  // Lines with width 0 are pure fills (e.g. heating phases on the thermostat).
  const hasStroke = (s) => !(s.lineStyle && s.lineStyle.width === 0);
  // Stacked bands (min/max) or fills that HA draws itself.
  const isBand = (s) => isLine(s) && (s.stack || s.areaStyle);
  // HA's own fills that are not a min/max band (e.g. heating phases): leave those charts alone.
  const isOwnFill = (s) => isLine(s) && s.areaStyle && !s.stack;

  const refineSeries = (el, series) => {
    if (!Array.isArray(series)) return series;
    const style = getComputedStyle(el);
    const width = num(style, "--rf-chart-line-width");
    if (width === undefined) return series; // no Interior theme active
    const fillTop = num(style, "--rf-chart-fill-opacity") ?? 0;
    const maxFilled = num(style, "--rf-chart-fill-max-series") ?? 2;
    // Share of the top opacity that is kept at the bottom edge (0 = fades out fully).
    // A small floor keeps the fill from ending in a bare band along the axis.
    const floor = Math.min(Math.max(num(style, "--rf-chart-fill-floor") ?? 0, 0), 1);

    // Fill only for simple line charts: if HA draws its own fills, leave them.
    // A min/max band (statistics, e.g. the chart in the entity details dialog) is fine:
    // the fill goes under the mean line, the band stays as HA draws it.
    // With many lines no fill (gets muddy); with two, each at half strength.
    const lines = series.filter((s) => isLine(s) && hasStroke(s) && !isBand(s) && s.data?.length);
    const fillAlpha =
      fillTop > 0 && !series.some(isOwnFill) && lines.length <= maxFilled
        ? fillTop / Math.max(lines.length, 1)
        : 0;

    return series.map((s) => {
      if (!isLine(s) || !hasStroke(s)) return s;
      const out = { ...s, lineStyle: { ...s.lineStyle, width } };
      const top = fillAlpha && !isBand(s) && withAlpha(s.color, fillAlpha);
      if (top) {
        out.areaStyle = {
          origin: "start", // down to the bottom edge of the chart, not to 0
          color: {
            type: "linear",
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: top },
              { offset: 1, color: withAlpha(s.color, fillAlpha * floor) },
            ],
          },
        };
      }
      return out;
    });
  };

  customElements.whenDefined("ha-chart-base").then(() => {
    const proto = customElements.get("ha-chart-base")?.prototype;
    const original = proto?._getSeries;
    if (typeof original !== "function" || original.__interior) return;
    const patched = function (...args) {
      const series = original.apply(this, args);
      try {
        return refineSeries(this, series);
      } catch (err) {
        return series;
      }
    };
    patched.__interior = true;
    proto._getSeries = patched;
    // Update already drawn charts once with the new series.
    findAll("ha-chart-base").forEach((el) => {
      try {
        if (el.chart && el.data) el.chart.setOption({ series: el._getSeries() });
      } catch (err) {
        /* stays at HA default */
      }
    });
  });

  // ───── 2) SVG graphs (sensor card, trend feature) ─────
  // HA draws the line and fill as masks over a rectangle in --accent-color.
  // The fill gradient (opaque at the top, transparent at the bottom) lives further down in
  // fadeFill(): an SVG gradient directly in the mask, no CSS mask-image.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    .line {
      stroke-width: var(--rf-chart-line-width-svg, 2px);
      opacity: var(--rf-chart-line-opacity-svg, 0.8);
    }
    .fill {
      opacity: var(--rf-chart-fill-opacity-svg, 0.1);
    }
    /* Color: HA sets it as a fill attribute (--accent-color). The theme sets --rf-graph-color
       only where HA would produce gray (trend graph in sensor tiles). */
    rect {
      fill: var(--rf-graph-color, var(--accent-color));
    }
  `);

  adoptSheet("hui-graph-base", sheet);

  // Room below the curve: HA stretches the curve over the full height (minimum = bottom edge),
  // which leaves hardly any room for the fill and makes the gradient invisible. We squeeze the
  // y values upward (--rf-chart-headroom-svg = share of the height kept free at the bottom),
  // the way history charts keep some room to the axis. Without the theme: unchanged.
  const squeeze = (el, coords) => {
    if (!Array.isArray(coords) || !coords.length) return coords;
    const k = num(getComputedStyle(el), "--rf-chart-headroom-svg");
    if (!k || k <= 0 || k >= 1) return coords;
    return coords.map((c) => (Array.isArray(c) ? [c[0], c[1] * (1 - k), ...c.slice(2)] : c));
  };
  // Fill gradient. Previously via CSS mask-image on the <path> inside the <mask>: Safari/WebKit
  // can't do that on SVG elements, so the fill stayed solid there. Now we put a
  // <linearGradient> into the same <mask> (same SVG, same shadow root, own ID per chart)
  // and set it as the path's fill: opaque white at the top, transparent at the bottom.
  // In a mask that means: full fill at the top, nothing at the bottom.
  // --rf-chart-fill-fade-svg = how strongly the fill fades out downward (1 = fully).
  // Without the theme (variable missing): HA default, solid fill.
  const SVG_NS = "http://www.w3.org/2000/svg";
  let fadeCount = 0;
  const fadeFill = (el) => {
    const path = el.shadowRoot?.querySelector("mask path.fill");
    if (!path) return;
    const mask = path.parentNode;
    const fade = num(getComputedStyle(el), "--rf-chart-fill-fade-svg");
    let grad = mask.querySelector("linearGradient.rf-fade");
    if (fade === undefined || fade <= 0) {
      // Theme switched or not Interior: back to the HA default.
      if (grad) {
        grad.remove();
        path.setAttribute("fill", "white");
      }
      return;
    }
    if (!grad) {
      grad = document.createElementNS(SVG_NS, "linearGradient");
      grad.setAttribute("class", "rf-fade");
      grad.id = `rf-fade-${++fadeCount}`;
      // Default units (objectBoundingBox): from the highest point of the curve down
      // to the bottom edge, like the CSS mask before.
      grad.setAttribute("x1", "0");
      grad.setAttribute("y1", "0");
      grad.setAttribute("x2", "0");
      grad.setAttribute("y2", "1");
      for (const offset of ["0", "1"]) {
        const stop = document.createElementNS(SVG_NS, "stop");
        stop.setAttribute("offset", offset);
        stop.setAttribute("stop-color", "white");
        grad.appendChild(stop);
      }
      mask.insertBefore(grad, mask.firstChild);
    }
    grad.lastChild.setAttribute("stop-opacity", String(Math.max(0, 1 - Math.min(fade, 1))));
    const ref = `url(#${grad.id})`;
    if (path.getAttribute("fill") !== ref) path.setAttribute("fill", ref);
  };

  customElements.whenDefined("hui-graph-base").then(() => {
    const proto = customElements.get("hui-graph-base")?.prototype;
    const original = proto?._setCoordinates;
    if (typeof original !== "function" || original.__interior) return;
    const patched = function (coords, ...rest) {
      let out = coords;
      try {
        out = squeeze(this, coords);
      } catch (err) {
        /* HA default */
      }
      return original.call(this, out, ...rest);
    };
    patched.__interior = true;
    proto._setCoordinates = patched;

    // Ensure the fill gradient after every render (Lit may recreate the group).
    const originalUpdated = proto.updated;
    proto.updated = function (...args) {
      if (typeof originalUpdated === "function") originalUpdated.apply(this, args);
      try {
        fadeFill(this);
      } catch (err) {
        /* HA default */
      }
    };

    findAll("hui-graph-base").forEach((el) => {
      try {
        if (el.coordinates) el._setCoordinates(el.coordinates);
        el.requestUpdate();
      } catch (err) {
        /* HA default */
      }
    });
  });

  // ───── 3) Big numbers ─────
  // HA sets tracking and size on the :host of ha-big-number; our sheet comes after it
  // and wins. Without the theme: HA default (inherited weight, -0.25px).
  const bigNumber = new CSSStyleSheet();
  bigNumber.replaceSync(`
    :host {
      font-weight: var(--rf-number-weight, inherit);
      letter-spacing: var(--rf-number-tracking, -0.25px);
      font-variant-numeric: var(--rf-number-numeric, normal);
    }
  `);
  adoptSheet("ha-big-number", bigNumber);
})();
