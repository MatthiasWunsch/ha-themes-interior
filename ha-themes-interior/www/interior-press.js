// Interior: press feedback for tiles and buttons, designed for touch.
//
// Why a script instead of :active?
//  1) A quick tap often lasts only 50–80 ms. :active applies for that long, then the
//     animation snaps back before it became visible. Here the pressed state stays
//     for at least MIN_PRESSED ms and then eases out slowly.
//  2) :active sticks (especially on iOS) while the finger is already scrolling or
//     swiping away. Here the state drops immediately once the gesture is no longer a
//     tap: same threshold as HA's action handler (10 px), which also stops firing
//     “tap” beyond it. Likewise on pointercancel (the browser takes over scrolling).
//
// The script only sets the “rf-pressed” attribute – on the interactive tile icon if
// the press starts there, otherwise on the card (hui-tile-card / hui-button-card with the
// card-mod classes type-tile / type-button). The look is defined in the theme (card-mod).
// If the press starts in a tile's features (slider, buttons), nothing happens.
//
// While the script runs, it turns off the theme's :active rules (--rf-press-native: none).
// Without it, the previous :active behavior remains as the fallback.
// Without an Interior theme there are no rules for rf-pressed, so nothing changes.
// Loaded as /local/interior-press.js via frontend → extra_module_url.
(() => {
  if (window.__interiorPress) return;
  window.__interiorPress = true;

  const ATTR = "rf-pressed";
  const SLOP = 10; // px, like HA's action handler
  const MIN_PRESSED = 180; // ms, minimum time the press stays visible

  const sheet = document.createElement("style");
  sheet.textContent = "html { --rf-press-native: none; }";
  document.head.append(sheet);

  let current; // { el, id, x, y, t, mouse }
  let releaseTimer;

  const clear = () => {
    clearTimeout(releaseTimer);
    releaseTimer = undefined;
    if (current) current.el.removeAttribute(ATTR);
    current = undefined;
  };

  // Press ends normally: wait out the rest of the minimum duration, then release.
  const release = () => {
    if (!current || releaseTimer) return;
    const rest = MIN_PRESSED - (performance.now() - current.t);
    if (rest <= 0) clear();
    else releaseTimer = setTimeout(clear, rest);
  };

  const isCard = (el) =>
    el.classList && (el.classList.contains("type-tile") || el.classList.contains("type-button"));

  // Determine the press target from the event path (inside out).
  const findTarget = (path) => {
    for (const el of path) {
      if (!(el instanceof Element)) continue;
      const tag = el.localName;
      if (tag === "hui-card-features" || tag === "hui-card-feature") return undefined;
      if (tag === "ha-tile-icon") return el.hasAttribute("interactive") ? el : undefined;
      if (isCard(el)) return el;
    }
    return undefined;
  };

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      const el = findTarget(e.composedPath());
      clear();
      if (!el) return;
      current = {
        el,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        mouse: e.pointerType === "mouse",
      };
      el.setAttribute(ATTR, "");
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    "pointermove",
    (e) => {
      if (!current || releaseTimer || e.pointerId !== current.id) return;
      // Mouse: release as soon as the pointer leaves the target. Touch/pen: past the threshold.
      const gone = current.mouse
        ? !e.composedPath().includes(current.el)
        : Math.hypot(e.clientX - current.x, e.clientY - current.y) > SLOP;
      if (gone) clear();
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    "pointerup",
    (e) => {
      if (current && e.pointerId === current.id) release();
    },
    { capture: true, passive: true }
  );

  // Cancel: release immediately, without the minimum duration.
  for (const type of ["pointercancel", "scroll", "wheel"]) {
    window.addEventListener(type, () => current && !releaseTimer && clear(), {
      capture: true,
      passive: true,
    });
  }
  window.addEventListener("blur", (e) => e.target === window && clear());
  document.addEventListener("visibilitychange", clear);
})();
