# Accessibility Reference

Reference for surface roles, forced-colors mapping, high-contrast solver options, surface distinction config, and emission ordering. For the narrative, see [Preferences](/preferences).

## The `role` field

Every surface has a semantic role. Role is the only accessibility input — it drives the forced-colors mapping and feeds future accessibility axes.

```ts
interface SurfaceConfig {
  position: number;
  role?: "surface" | "interactive" | "alert" | "link"; // default: "surface"
  // ...
}
```

| Role          | Meaning                            | Example surfaces     |
| ------------- | ---------------------------------- | -------------------- |
| `surface`     | Standard content surface (default) | `page`, `card`       |
| `interactive` | Button-like                        | `action`             |
| `alert`       | Status / notification              | `success`, `error`   |
| `link`        | Hyperlink surface                  | Link-styled elements |

Most surfaces are `surface`. Tag `action` and similar as `interactive`. Tag status surfaces as `alert`.

## Forced colors

`@media (forced-colors: active)` cedes each surface to the OS palette based on its role.

| Role          | Surface           | Text                      | Border                    |
| ------------- | ----------------- | ------------------------- | ------------------------- |
| `surface`     | `Canvas`          | `CanvasText`              | `CanvasText`              |
| `interactive` | `ButtonFace`      | `ButtonText`              | `ButtonBorder`            |
| `alert`       | `Canvas` → `Mark` | `CanvasText` → `MarkText` | `CanvasText` → `MarkText` |
| `link`        | `Canvas`          | `LinkText`                | `CanvasText`              |

Across every role:

- `.text-link` → `LinkText`
- `.text-disabled` → `GrayText`
- `[aria-disabled="true"]` → `GrayText` (text and border color, matching native `[disabled]`)

### Alert feature-query enhancement

`alert`-role surfaces emit a `Canvas` / `CanvasText` baseline and upgrade inside `@supports (color: Mark) and (color: MarkText)` to `Mark` background with `MarkText` foreground and border tokens. Using `@supports` ensures browsers without `Mark`/`MarkText` stay on the `Canvas`/`CanvasText` baseline instead of invalidating unregistered custom properties at computed-value time.

### Text utilities

Two utilities accompany the system color story:

- `.text-link` — links, underlined. Under forced colors: `LinkText`.
- `.text-disabled` — disabled text. Under forced colors: `GrayText`.

## High contrast

`@media (prefers-contrast: more), (prefers-contrast: custom)` re-solves surfaces with tighter targets and an optional separate high-contrast scale.

Each `PolarityScale` can optionally declare a `highContrast` companion scale:

```ts
scale: {
  page: {
    light: [0.975, 0.955, 0.9, 0.85, 0.78],
    dark: [0.1, 0.18, 0.25, 0.32, 0.4],
    highContrast: {
      light: [0.99, 0.982, 0.96, 0.94, 0.912],
      dark: [0.04, 0.072, 0.1, 0.128, 0.16],
    },
  },
  inverted: {
    // No highContrast: inverted already lives at the edge of what
    // the architecture allows. HC mode uses target bumps only.
    light: [0.1, 0.12],
    dark: [0.9, 0.88],
  },
}
```

When HC is active, the solver re-solves text and border values against:

- The HC scale, if present, and
- Tighter default targets (`TEXT_GRADES_HIGH_CONTRAST`: `high: 100, strong: 100, subtle: 95, subtlest: 90`).

### Configurable targets

The library caps `high` at 100 by default — the APCA practical ceiling. Users with stricter accessibility needs can override:

```ts
accessibility: {
  textGrades: { high: 108, strong: 105, subtle: 100, subtlest: 95 },
  borderTargets: { decorative: 25, interactive: 60, critical: 90 },
}
```

### `deriveHcScale`

`deriveHcScale` is a helper for the _config-authoring step_ — not the runtime. It pushes each position toward its mode's extreme:

```ts
import { deriveHcScale } from "@design-axioms/color";
const pageHc = deriveHcScale(base.page, { factor: 0.6 });
// Inline the result into your config — don't derive at runtime.
```

The helper is opt-in; most configurations are clearer with explicit arrays.

### Inverted polarity under HC

Inverted surfaces swap `light-dark()` branches at emission time so children inherit `color-scheme: dark` (and vice versa) correctly. The HC media block **replicates the same swap** so inverted HC values land in the right branch. If you hand-author the HC emission (e.g. in a framework that can't run the generator), preserve this.

## Emission ordering

The generator emits blocks in this order, using `:where()` on state modifiers and simulation selectors so every block stays at uniform `(0,1,0)` specificity (and supporting opt-in ordered `@layer` sub-layers via `layer: true`):

1. `@property` registrations and root declarations
2. Base surface classes (default mode)
3. Surface state variants (`.surface-*:where(:hover)`, `.surface-*:where(:active)`)
4. Text utilities
5. Border utilities
6. Hue utilities
7. `.hc-simulate` class (if `highContrastSimulationClass` option set)
8. `.fc-simulate` class (if `forcedColorsSimulationClass` option set)
9. `@media (prefers-contrast: more), (prefers-contrast: custom)` — HC overrides
10. `@media (forced-colors: active)` — forced-colors overrides

Simulations precede OS media queries so real OS preferences always win over demo previews, and HC precedes forced-colors so users who match both (`prefers-contrast: custom` and `forced-colors: active`) receive the OS forced-colors palette.

## Simulation classes

For docs and tooling that want to preview accessibility regimes without changing OS settings, the generator accepts two options:

```ts
generateCSS(output, {
  highContrastSimulationClass: "hc-simulate",
  forcedColorsSimulationClass: "fc-simulate",
});
```

Each emits a class-triggered copy of the corresponding media-query block using `:where(.<simClass>)` for light-DOM elements and a **separate** `:host-context(.<simClass>)` rule block guarded by `@media (forced-colors: none)` for Chromium shadow roots (splitting `:host-context()` out ensures Firefox and Safari never discard the light-DOM simulation rules). Leave unset in production CSS; rely on the media queries alone.

## Surface distinction

The system guarantees that adjacent same-polarity surfaces stay visually distinguishable. When lightness stagger falls below APCA Lc 45, the generator emits a distinction mechanism — by default an inset 1px border sourced from `--axm-border-decorative`.

The rule is checked per-mode (base and HC) and per-surface. Two outs:

- The outermost surface in each polarity (position 0) never carries distinction — there is nothing outside it to be distinguished from.
- Per-surface overrides (`distinction.overrides`) let users opt out (`false`), opt in (`true`), or supply their own CSS snippet.

Atmosphere (`targetChroma > 0`) does **not** rescue the rule. The taper in §5 reduces effective chroma to near-zero at the lightness extremes where our surfaces live, so a colored surface next to an achromatic one of the same lightness is still at the same lightness — and that's what spatial perception reads. Atmosphere is a secondary signal layered on top of the lightness-derived distinction.

### Configuration

```ts
distinction: {
  threshold: 45,          // APCA Lc. Default 45 (APCA "essential non-text").
  mechanism: "inset",     // "inset" | "border" | "none"
  token: "decorative",    // which border token to source from
  overrides: {            // per-surface escape hatches
    card: false,          // skip card's distinction
    workspace: "outline: 2px dashed red",  // custom
  },
}
```

The default mechanism is an inset box-shadow because it doesn't affect layout. Under `@media (forced-colors: active)` (where browsers strip `box-shadow`), surfaces relying on `"inset"` automatically switch to `box-shadow: none` and a real `1px` system-color border so Tier 1 surface distinction holds. If you prefer a real border in all modes, set `mechanism: "border"`.

### Diagnostics

`mechanism: "none"` suppresses CSS emission but keeps the solver's `needsDistinction` / `needsDistinctionHighContrast` flags. CLI `validate` and downstream tooling can still report where distinction would be required.

### Fallback

The emitted declaration uses `var(--axm-border-decorative, currentColor)`. If a consumer configures distinction without `borderTargets`, the border token is undefined and the fallback keeps the distinction visible against the surface's current text color.

## Reduced contrast

The default scale serves as the low-contrast case. There's no separate `prefers-contrast: less` scale.

## Out of scope

- **`prefers-reduced-motion`** — generated surface classes do not bake in CSS transitions; apps that animate mode changes should opt in behind `@media (prefers-reduced-motion: no-preference)`.
- **Font size / zoom** — font size affects APCA thresholds in practice (smaller text needs higher contrast). The default targets are calibrated for ~14–16px body copy. Apps with smaller text should raise their targets.
