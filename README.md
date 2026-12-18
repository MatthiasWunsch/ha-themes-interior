# Interior

*Home Assistant that feels like home.*

Interior is a family of themes for Home Assistant. It treats the dashboard like a place to
live: calm surfaces, clear states, comfortable colours, light only where something is on,
and motion that behaves the way you expect. Each theme has its own character. They share
the same structure, the same behaviour and the same care for details.

| | |
|---|---|
| **Interior Refine** | Home Assistant's default, refined. Familiar rooms, finished with care. |
| **Interior Atelier** | A study at dusk. Oak, dark green and soft light for the home you live in. |

More about Interior, its design and the story behind it: **[matthiaswunsch.com/interior](https://matthiaswunsch.com/interior/)**

| | Light | Dark |
|---|---|---|
| **Refine** | ![Interior Refine, light mode](images/refine-light.jpg) | ![Interior Refine, dark mode](images/refine-dark.jpg) |
| **Atelier** | ![Interior Atelier, light mode](images/atelier-light.jpg) | ![Interior Atelier, dark mode](images/atelier-dark.jpg) |

<sub>Screenshots: Home Assistant 2026.12 with its demo entities, card-mod and all companion scripts.</sub>

---

## Interior Refine

**The house as you found it, honoured and polished.**

Home Assistant's default theme is the shared language of millions of homes. Refine doesn't
replace it. It builds on it and adapts it in subtle ways: the plaster is smoothed, the trim
is painted, the light is a little warmer. Calmer neutrals, quieter edges, clearer states,
gentler motion.

- Warm stone neutrals in light mode, graphite in dark mode
- Dove blue accent (`#4A6894` light, `#9DB3D6` dark), chosen for contrast in both
- Flat, without losing contrast where it is needed
- Light and dark mode, following your device

## Interior Atelier

**The room you made your own.**

A study at dusk. Oak bookshelves along dark green walls, a soft rug, an old solid-wood desk
under a lamp. The walls are sage and deep green, the cards sit on them like dark linen with
a faint grain, and the accent is oak in lamplight. It is not a "dark mode". It is home mode.

- Sage wall in light mode, near-black forest green in dark mode
- Dark, softly translucent cards with a quiet grain texture, in both modes
- Oak as the primary colour, plum blossom for badges and highlights
- Its own chart and energy palette that reads well on dark green
- Light and dark mode, following your device

---

## What both themes do

**States you can read at a glance.** A tile that is on looks on, and one that is off steps
back. Lights keep their tile calm and show their state in the icon, in a few honest tones
(warm, neutral, cool, or the colour family) rather than every slightly different white.
Climate only glows while it is actually heating or cooling, not merely when it is switched on.

**Light where there is light.** Area cards pick up a warm glow when a lamp in that room is
on, and a soft warm or cool edge while the room is being heated or cooled.

**Motion that settles.** One set of curves and durations for everything that moves. Dialogs
rise in gently and leave quickly, switches settle with a small spring, pages fade in instead
of popping in half-built, and cards glide to their new place when the layout shifts.
Switching between light and dark crossfades. With reduced motion turned on, all of it steps
aside.

**Typography that holds still.** Geist, self-hosted. Tabular figures, so values don't
jitter as they change. Bold page titles, tighter headings.

**Finished in the corners.** Charts with thin lines and a soft fill. Toasts, alerts, error
cards, the code editor, date pickers, data tables, the history timeline, integration logos
and the media card all belong to the same room, instead of falling back to Home Assistant's
greys and blues.

---

## Requirements

- Home Assistant 2026.12 or newer (that is what the themes are built and tested on)
- Optional, recommended: [card-mod](https://github.com/thomasloven/lovelace-card-mod) 4

## Installation

### 1. Install the themes

**HACS** (custom repository, until Interior is in the default store):
HACS → ⋮ → Custom repositories → add `https://github.com/MatthiasWunsch/ha-themes-interior`
with type **Theme** → search for "Interior" → Download.

**Manual:** copy `themes/interior.yaml` into your `config/themes/` folder.

Either way, `configuration.yaml` needs themes enabled:

```yaml
frontend:
  themes: !include_dir_merge_named themes
```

`themes/interior.yaml` holds both themes, Interior Refine and Interior Atelier.

### 2. Add the companion scripts and fonts

The themes work on their own: colours, surfaces, sizes and states all come from the theme
file. A small set of scripts adds what theme variables can't reach in Home Assistant: the
fonts, chart styling, motion, the light tones, the room glow and more. They do nothing
under any other theme.

HACS installs only the theme file, so copy these by hand:

- everything in `www/` of this repo into your `config/www/` folder, so that you end up with
  `config/www/interior-*.js` and `config/www/fonts/*.woff2`

Then load the scripts on every page via `extra_module_url` (merge this with your existing
`frontend:` block, don't add a second one):

```yaml
frontend:
  themes: !include_dir_merge_named themes
  extra_module_url:
    - /local/interior-fonts.js?v=0.1.0
    - /local/interior-charts.js?v=0.1.0
    - /local/interior-press.js?v=0.1.0
    - /local/interior-glow.js?v=0.1.0
    - /local/interior-badges.js?v=0.1.0
    - /local/interior-titles.js?v=0.1.0
    - /local/interior-brands.js?v=0.1.0
    - /local/interior-motion.js?v=0.1.0
    - /local/interior-ambient.js?v=0.1.0
    - /local/interior-type.js?v=0.1.0
    - /local/interior-markdown.js?v=0.1.0
```

Restart Home Assistant after changing `frontend:`.

| Script | What it does |
|---|---|
| `interior-fonts.js` | Loads Geist (and Inter, Manrope) from `/local/fonts/`. Fonts download only when text uses them. |
| `interior-charts.js` | Thin chart lines with a soft fill, tile trend graphs in the accent colour, calmer big numbers. |
| `interior-press.js` | Press feedback on touch: stays visible after a quick tap, ends at once on scroll. |
| `interior-glow.js` | Decides which tiles carry colour (lights by tone, climate while heating or cooling). |
| `interior-badges.js` | Keeps badge edges from being clipped in a scrolling badge row. |
| `interior-titles.js` | Styles parts that have no theme variable: page titles, media card, toasts, alerts, tables. Applied before the first paint, so nothing flashes. |
| `interior-brands.js` | Picks the right integration logo variant for the card colour (dark logos on dark cards are swapped). |
| `interior-motion.js` | Dialog, page and layout motion, springs, and the light/dark crossfade. |
| `interior-ambient.js` | The room glow on area cards and area headings. |
| `interior-type.js` | Tabular figures, thermostat number details, tighter tracking for headings. |
| `interior-markdown.js` | Markdown cards keep their height from the first frame, so views don't jump on load. |

You can leave out any script you don't want. That detail then falls back to Home
Assistant's own look.

### 3. Optional: card-mod

With [card-mod](https://github.com/thomasloven/lovelace-card-mod) installed (HACS →
Dashboard → "card-mod", and add it to `extra_module_url` as its README describes), tiles get
their press feedback, the active tile treatment and a few finer details. Without it,
everything else still works.

### 4. Choose a room

Profile → Theme → **Interior Refine** or **Interior Atelier**. Leave the mode on Auto to
follow your device.

---

## Updating

- **Theme:** HACS shows updates like any other repository. Manually: replace
  `themes/interior.yaml`, then Developer tools → Actions → `frontend.reload_themes`.
- **Scripts:** copy the new `www/` files, change the `?v=` in `extra_module_url` to the new
  version and restart. Without the new `?v=`, browsers keep the old files.
- The Companion App caches the frontend: reset its frontend cache after an update.

## Good to know

- The login page can't be themed: Home Assistant loads user themes only after sign-in.
- Some details rely on Home Assistant internals. If an update changes them, that detail
  falls back to Home Assistant's default look instead of breaking.
- Every value is a CSS variable (`--rf-*`), so you can use the palette in your own cards,
  for example `var(--rf-accent)`.
- To compare with and without a script, set its off switch before the page loads, for
  example `window.__interiorMotion = true`.

## More rooms

Interior is meant to grow. New colour schemes will arrive as new themes in the same family.

## License

The themes and scripts are released under the [MIT License](LICENSE).
The fonts in `www/fonts/` ([Geist](https://github.com/vercel/geist-font),
[Inter](https://github.com/rsms/inter), [Manrope](https://github.com/googlefonts/manrope))
are licensed under the SIL Open Font License 1.1, see [`www/fonts/OFL.txt`](www/fonts/OFL.txt).
