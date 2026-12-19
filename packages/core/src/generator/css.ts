/**
 * CSS generator.
 *
 * Takes SolverOutput and produces CSS using `light-dark()` (§1).
 * Each surface class writes local tokens; text/border utilities
 * consume the nearest ancestor surface's context.
 *
 * Architecture decisions encoded here:
 * - `light-dark()` for mode switching (§1)
 * - Surface classes reset local context (§7, §10)
 * - Atmosphere (hue/chroma) inherits independently of lightness (§9)
 * - Taper as single calc() expression (§5)
 * - Uniform (0,1,0) specificity via `:where()` + strict emission order
 *   (and optional `@layer` sub-layers) so OS preference regimes always
 *   outrank base surfaces, interactive states, and demo simulations.
 */

import type {
  DistinctionConfig,
  DistinctionMechanism,
  DistinctionToken,
  SolvedSurface,
  SolverOutput,
  SurfaceRole,
} from "../types.ts";
import { converter, formatHex, parse } from "culori";

const toOklch = converter("oklch");

export interface GeneratorOptions {
  prefix?: string;
  selector?: string;
  keyColors?: Record<string, string>;
  /**
   * When set, also emit a class-triggered copy of the high-contrast
   * overrides that matches any ancestor with this class. Intended for
   * demo/preview simulation — a docs demo can apply the class to
   * visualize HC mode without changing OS settings. Leave unset in
   * production CSS; rely on the media query alone.
   */
  highContrastSimulationClass?: string;
  /**
   * When set, also emit a class-triggered copy of the forced-colors
   * overrides that matches any ancestor with this class. Intended for
   * demo/preview simulation — a docs demo can apply the class to
   * visualize forced-colors mode without changing OS settings. Leave
   * unset in production CSS; rely on the media query alone.
   */
  forcedColorsSimulationClass?: string;
  /**
   * Cross-surface distinction config (§6 tier-1). Controls the
   * mechanism the generator emits on surfaces the solver flagged as
   * `needsDistinction`. When unset, the library defaults apply
   * (`inset` mechanism, `decorative` token, no overrides).
   */
  distinction?: DistinctionConfig;
  /**
   * When set, wrap generated rules in ordered CSS cascade layers:
   * `<name>.tokens, <name>.surfaces, <name>.states, <name>.utilities, <name>.sim, <name>.regimes`.
   * Pass `true` to use `prefix` (default `"axm"`), or a custom CSS layer
   * prefix string. Leave unset/false for unlayered output (safe alongside
   * unlayered resets such as Normalize or VitePress).
   */
  layer?: boolean | string;
}

const LAYER_PREFIX_PATTERN = /^[a-zA-Z_-][a-zA-Z0-9_-]*(\.[a-zA-Z_-][a-zA-Z0-9_-]*)*$/;

function resolveLayerPrefix(layer: boolean | string | undefined, prefix: string): string | null {
  if (!layer) return null;
  const resolved = layer === true ? prefix : layer;
  if (!LAYER_PREFIX_PATTERN.test(resolved)) {
    throw new Error(
      `Invalid layer: ${JSON.stringify(layer)}. ` +
        `Must be a valid CSS cascade layer name matching ${LAYER_PREFIX_PATTERN}.`,
    );
  }
  return resolved;
}

function wrapInLayer(layerPrefix: string | null, sublayer: string, body: string): string {
  if (!layerPrefix) return body;
  const indented = body
    .split("\n")
    .map((line) => (line.length > 0 ? `  ${line}` : ""))
    .join("\n");
  return `@layer ${layerPrefix}.${sublayer} {\n${indented}\n}`;
}

/**
 * Resolve the distinction declaration for a surface, given config and
 * the surface's slug. Returns the CSS declaration to inject (e.g.
 * "box-shadow: inset 0 0 0 1px var(--axm-border-decorative, currentColor)")
 * or null to emit nothing.
 */
function resolveDistinction(
  slug: string,
  needs: boolean,
  config: DistinctionConfig | undefined,
  prefix: string,
): string | null {
  const override = config?.overrides?.[slug];
  const mechanism: DistinctionMechanism = config?.mechanism ?? "inset";
  const token: DistinctionToken = config?.token ?? "decorative";

  // Per-surface override wins over rule outcome.
  if (override === false) return null;
  if (typeof override === "string") return override;
  // Rule didn't flag it and user didn't force it on.
  if (override !== true && !needs) return null;
  if (mechanism === "none") return null;

  // Fall back to currentColor: if a consumer configures distinction
  // but omits borderTargets, the border token var will be unresolved.
  // currentColor keeps the distinction visible against whatever text
  // color the surface already established.
  const color = `var(--${prefix}-border-${token}, currentColor)`;
  if (mechanism === "inset") {
    return `box-shadow: inset 0 0 0 1px ${color}`;
  }
  // mechanism === "border"
  return `border: 1px solid ${color}`;
}

/**
 * Under real OS `forced-colors: active`, browsers strip `box-shadow` to
 * `none` and strip background polarity inversion (mapping both page and
 * inverted surfaces to `Canvas`). Surfaces that rely on `"inset"` distinction
 * or polarity inversion therefore lose their boundary unless given a real
 * `1px` `border`.
 */
function resolveForcedColorsDistinction(
  slug: string,
  needs: boolean,
  role: SurfaceRole | undefined,
  isInverted: boolean,
  config: DistinctionConfig | undefined,
  prefix: string,
): string[] {
  const override = config?.overrides?.[slug];
  const mechanism: DistinctionMechanism = config?.mechanism ?? "inset";
  const token: DistinctionToken = config?.token ?? "decorative";

  if (override === false || typeof override === "string") return [];
  if (mechanism === "none") return [];

  if (!isInverted) {
    if (override !== true && !needs) return [];
    if (mechanism !== "inset") return [];
  } else if (mechanism === "border" && (override === true || needs)) {
    return [];
  }

  const borderToken = role === "interactive" && !config?.token ? "interactive" : token;
  const fallback = role === "interactive" ? "ButtonBorder" : "CanvasText";
  return [
    "box-shadow: none;",
    `border: 1px solid var(--${prefix}-border-${borderToken}, ${fallback});`,
  ];
}

/**
 * Generate the complete CSS for a solved color system.
 */
export function generateCSS(output: SolverOutput, options: GeneratorOptions = {}): string {
  const prefix = options.prefix ?? "axm";
  const selector = options.selector ?? ":root";
  const layerPrefix = resolveLayerPrefix(options.layer, prefix);

  const sections: string[] = [];

  if (layerPrefix) {
    sections.push(
      `@layer ${layerPrefix}.tokens, ${layerPrefix}.surfaces, ${layerPrefix}.states, ${layerPrefix}.utilities, ${layerPrefix}.sim, ${layerPrefix}.regimes;`,
    );
  }

  const keyColors = options.keyColors;

  // Registered properties (global at-rules, not scoped by @layer)
  sections.push(generateProperties(prefix));

  // Root: color-scheme + default atmosphere + key color primitives
  sections.push(wrapInLayer(layerPrefix, "tokens", generateRoot(selector, prefix, keyColors)));

  // Engine: computation layer comments
  sections.push(generateEngine(prefix));

  // Base surface classes
  sections.push(
    wrapInLayer(layerPrefix, "surfaces", generateSurfaces(output, prefix, options.distinction)),
  );

  // Surface interactive states (uniform (0,1,0) specificity via :where())
  const statesSection = generateSurfaceStates(output, prefix);
  if (statesSection) {
    sections.push(wrapInLayer(layerPrefix, "states", statesSection));
  }

  // Utilities: text, border, hue
  sections.push(wrapInLayer(layerPrefix, "utilities", generateTextUtilities(prefix)));
  sections.push(wrapInLayer(layerPrefix, "utilities", generateBorderUtilities(prefix)));
  if (keyColors) {
    sections.push(wrapInLayer(layerPrefix, "utilities", generateHueUtilities(prefix, keyColors)));
  }

  // Class-triggered demo/preview simulations — emitted BEFORE real OS
  // media-query regimes so real user preferences always win.
  if (options.highContrastSimulationClass) {
    const simSection = generateHighContrastSimulation(
      output,
      prefix,
      options.highContrastSimulationClass,
      options.distinction,
    );
    if (simSection) sections.push(wrapInLayer(layerPrefix, "sim", simSection));
  }

  if (options.forcedColorsSimulationClass) {
    const fcSim = generateForcedColorsSimulation(
      output,
      prefix,
      options.forcedColorsSimulationClass,
      options.distinction,
    );
    if (fcSim) sections.push(wrapInLayer(layerPrefix, "sim", fcSim));
  }

  // High-contrast overrides — re-solve with tighter targets/scale.
  // Must come BEFORE forced-colors so forced-colors wins the cascade
  // for users who have both (per MDN: `prefers-contrast: custom` matches
  // forced-colors users).
  const hcSection = generateHighContrast(output, prefix, options.distinction);
  if (hcSection) sections.push(wrapInLayer(layerPrefix, "regimes", hcSection));

  // Forced-colors overrides — cede colors to OS palette per surface role.
  sections.push(
    wrapInLayer(layerPrefix, "regimes", generateForcedColors(output, prefix, options.distinction)),
  );

  return sections.join("\n\n");
}

function generateProperties(prefix: string): string {
  return `/* Hue/chroma properties — inheriting */
@property --${prefix}-hue {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}

@property --${prefix}-chroma {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}`;
}

function generateRoot(
  selector: string,
  prefix: string,
  keyColors?: Record<string, string>,
): string {
  const keyColorLines = keyColors ? generateKeyColorPrimitives(prefix, keyColors) : "";
  return `/* Root — color-scheme drives light-dark() */
${selector} {
  color-scheme: light;
  --${prefix}-hue: 0;
  --${prefix}-chroma: 0;${keyColorLines}
}`;
}

function generateEngine(_prefix: string): string {
  return `/* Engine — computation layer */
/* Surface paint: oklch(lightness, tapered-chroma, hue) */
/* Taper: min(chroma, chroma × (1 - |2L - 1|)) — §5 safe bicone */
/* Text: inherits from nearest surface context */`;
}

function generateSurfaces(
  output: SolverOutput,
  prefix: string,
  distinction?: DistinctionConfig,
): string {
  const lines: string[] = ["/* Surface classes */"];

  const slugs = new Set<string>();
  for (const s of output.light.surfaces) slugs.add(s.slug);
  for (const s of output.dark.surfaces) slugs.add(s.slug);

  for (const slug of slugs) {
    const light = output.light.surfaces.find((s) => s.slug === slug);
    const dark = output.dark.surfaces.find((s) => s.slug === slug);

    if (!light || !dark) continue;

    lines.push(generateSurfaceClass(slug, light, dark, prefix, distinction));
  }

  return lines.join("\n\n");
}

function generateSurfaceStates(output: SolverOutput, prefix: string): string | null {
  const lines: string[] = ["/* Surface states */"];

  const slugs = new Set<string>();
  for (const s of output.light.surfaces) slugs.add(s.slug);
  for (const s of output.dark.surfaces) slugs.add(s.slug);

  for (const slug of slugs) {
    const light = output.light.surfaces.find((s) => s.slug === slug);
    const dark = output.dark.surfaces.find((s) => s.slug === slug);

    if (!light || !dark) continue;

    if (light.states && dark.states) {
      for (const stateName of Object.keys(light.states)) {
        const lightState = light.states[stateName];
        const darkState = dark.states?.[stateName];
        if (lightState && darkState) {
          lines.push(
            generateStateClass(slug, stateName, lightState.lightness, darkState.lightness, prefix),
          );
        }
      }
    }
  }

  return lines.length > 1 ? lines.join("\n\n") : null;
}

/**
 * Helper: emit an oklch() color string from lightness + atmosphere vars.
 * Atmosphere (hue/chroma) is referenced via custom properties so it
 * inherits independently of lightness (§9).
 * Chroma is tapered near lightness extremes via safe bicone (§5):
 *   min(C, C × (1 - |2L - 1|))
 * The min() is omitted in output: since L ∈ [0,1], the taper factor
 * (1 - |2L - 1|) is always in [0,1], so C × t ≤ C always holds.
 */
function oklchColor(lightness: number, prefix: string): string {
  const L = lightness.toFixed(4);
  const C = `var(--${prefix}-chroma)`;
  const taper = `calc(${C} * (1 - abs(2 * ${L} - 1)))`;
  return `oklch(${L} ${taper} var(--${prefix}-hue))`;
}

/**
 * Helper: emit a light-dark() expression wrapping two complete oklch() colors.
 * light-dark() only accepts <color> values, not bare numbers.
 */
function lightDarkColor(lightL: number, darkL: number, prefix: string): string {
  return `light-dark(${oklchColor(lightL, prefix)}, ${oklchColor(darkL, prefix)})`;
}

function generateSurfaceClass(
  slug: string,
  light: SolvedSurface,
  dark: SolvedSurface,
  prefix: string,
  distinction?: DistinctionConfig,
): string {
  // Atmosphere (hue/chroma) is never emitted on surface classes.
  // It inherits purely via CSS cascade, or is set explicitly via
  // hue utility classes (.hue-brand, etc.). Configured hue/chroma
  // on a surface affects solver math (safety margins) but not CSS output.

  // Inverted surfaces swap branches so that light-dark() picks the
  // opposite mode's values. Combined with color-scheme flipping,
  // this makes nesting work: children inherit color-scheme and
  // resolve their own light-dark() to the correct branch.
  const [lb, db] = light.polarity === "inverted" ? [dark, light] : [light, dark];

  const colorScheme = light.polarity === "inverted" ? `\n  color-scheme: dark;` : "";

  // Distinction (§6 tier-1): emit when solver flagged the surface OR
  // the user forced it on via overrides. The check uses base-mode
  // needsDistinction; the HC media block adds its own rule when HC
  // compression changes the answer.
  const needsBase = light.needsDistinction === true || dark.needsDistinction === true;
  const distinctionDecl = resolveDistinction(slug, needsBase, distinction, prefix);
  const distinctionLine = distinctionDecl ? `\n  ${distinctionDecl};` : "";

  return `.surface-${slug} {
  --${prefix}-surface: ${lightDarkColor(lb.lightness, db.lightness, prefix)};
  --${prefix}-text-high: ${lightDarkColor(lb.textValues.high, db.textValues.high, prefix)};
  --${prefix}-text-strong: ${lightDarkColor(lb.textValues.strong, db.textValues.strong, prefix)};
  --${prefix}-text-subtle: ${lightDarkColor(lb.textValues.subtle, db.textValues.subtle, prefix)};
  --${prefix}-text-subtlest: ${lightDarkColor(lb.textValues.subtlest, db.textValues.subtlest, prefix)};${
    lb.borderValues && db.borderValues
      ? `
  --${prefix}-border-decorative: ${lightDarkColor(lb.borderValues.decorative, db.borderValues.decorative, prefix)};
  --${prefix}-border-interactive: ${lightDarkColor(lb.borderValues.interactive, db.borderValues.interactive, prefix)};
  --${prefix}-border-critical: ${lightDarkColor(lb.borderValues.critical, db.borderValues.critical, prefix)};`
      : ""
  }
  background: var(--${prefix}-surface);${distinctionLine}${colorScheme}
}`;
}

function generateStateClass(
  slug: string,
  state: string,
  lightL: number,
  darkL: number,
  prefix: string,
): string {
  // Wrap pseudo-class / state modifier in :where() so state variants keep
  // uniform (0,1,0) specificity — they still override base .surface-* by
  // source order, while never outranking @media (prefers-contrast) or
  // @media (forced-colors: active).
  const selector =
    state === "hover"
      ? `.surface-${slug}:where(:hover)`
      : state === "active"
        ? `.surface-${slug}:where(:active)`
        : `.surface-${slug}:where(.${state})`;

  return `${selector} {
  --${prefix}-surface: ${lightDarkColor(lightL, darkL, prefix)};
}`;
}

function generateTextUtilities(prefix: string): string {
  // .text-link defaults to the strongest tier so links stay readable
  // even before forced-colors overrides LinkText.
  // .text-disabled defaults to subtlest and is remapped to GrayText
  // under forced-colors.
  return `/* Text utilities — consume nearest surface context */
.text-high { color: var(--${prefix}-text-high); }
.text-strong { color: var(--${prefix}-text-strong); }
.text-subtle { color: var(--${prefix}-text-subtle); }
.text-subtlest { color: var(--${prefix}-text-subtlest); }
.text-link { color: var(--${prefix}-text-link, var(--${prefix}-text-strong)); text-decoration: underline; }
.text-disabled { color: var(--${prefix}-text-disabled, var(--${prefix}-text-subtlest)); }`;
}

function generateBorderUtilities(prefix: string): string {
  return `/* Border utilities — consume nearest surface context */
.border-decorative { border-color: var(--${prefix}-border-decorative); }
.border-interactive { border-color: var(--${prefix}-border-interactive); }
.border-critical { border-color: var(--${prefix}-border-critical); }`;
}

/**
 * Baseline system color mapping per surface role under `forced-colors: active`.
 *
 * When forced-colors is on, the OS supplies a restricted palette
 * (CSS system color keywords). We cede our solved oklch() values and
 * map each surface to the appropriate system keyword based on its role.
 *
 * `alert` uses `Canvas` / `CanvasText` as its baseline, then upgrades to
 * `Mark` (background) + `MarkText` (foreground/border) inside a dedicated
 * `@supports (color: Mark) and (color: MarkText)` block so older browsers
 * never hit invalid-at-computed-value-time custom property failures.
 */
function forcedColorsForRole(role: SurfaceRole | undefined): {
  bg: string;
  fg: string;
  border?: string;
} {
  switch (role) {
    case "interactive":
      return {
        bg: "ButtonFace",
        fg: "ButtonText",
        border: "ButtonBorder",
      };
    case "alert":
      return {
        bg: "Canvas",
        fg: "CanvasText",
      };
    case "link":
      return {
        bg: "Canvas",
        fg: "LinkText",
      };
    case "surface":
    default:
      return {
        bg: "Canvas",
        fg: "CanvasText",
      };
  }
}

/**
 * Emit high-contrast overrides under
 * `@media (prefers-contrast: more), (prefers-contrast: custom)`.
 *
 * For each surface with HC companion values (light + dark both present),
 * write a rule that updates --axm-surface / --axm-text-* / --axm-border-*
 * to the HC-solved values.
 *
 * CRITICAL: inverted surfaces require the same branch swap as the base
 * surface class. Without it, HC values land in the wrong light-dark()
 * branch for inverted surfaces, breaking polarity under HC mode.
 *
 * Returns null if no surface has HC companion values — nothing to emit.
 */
function generateHighContrast(
  output: SolverOutput,
  prefix: string,
  distinction?: DistinctionConfig,
): string | null {
  const slugs = new Set<string>();
  for (const s of output.light.surfaces) {
    if (s.lightnessHighContrast !== undefined) slugs.add(s.slug);
  }
  for (const s of output.dark.surfaces) {
    if (s.lightnessHighContrast !== undefined) slugs.add(s.slug);
  }
  if (slugs.size === 0) return null;

  const lines: string[] = [
    "/* High contrast — re-solved with tighter targets/scale */",
    "@media (prefers-contrast: more), (prefers-contrast: custom) {",
  ];

  for (const slug of slugs) {
    const light = output.light.surfaces.find((s) => s.slug === slug);
    const dark = output.dark.surfaces.find((s) => s.slug === slug);
    if (!light || !dark) continue;
    if (
      light.lightnessHighContrast === undefined ||
      dark.lightnessHighContrast === undefined ||
      !light.textValuesHighContrast ||
      !dark.textValuesHighContrast
    ) {
      continue;
    }

    // Branch swap for inverted polarity, matching generateSurfaceClass.
    // Without this, HC values land in the wrong light-dark() branch and
    // inverted surfaces invert the wrong way under HC.
    const [lb, db] = light.polarity === "inverted" ? [dark, light] : [light, dark];

    const lbL = lb.lightnessHighContrast!;
    const dbL = db.lightnessHighContrast!;
    const lbText = lb.textValuesHighContrast!;
    const dbText = db.textValuesHighContrast!;
    const lbBorders = lb.borderValuesHighContrast;
    const dbBorders = db.borderValuesHighContrast;

    const body: string[] = [];
    body.push(`    --${prefix}-surface: ${lightDarkColor(lbL, dbL, prefix)};`);
    body.push(`    --${prefix}-text-high: ${lightDarkColor(lbText.high, dbText.high, prefix)};`);
    body.push(
      `    --${prefix}-text-strong: ${lightDarkColor(lbText.strong, dbText.strong, prefix)};`,
    );
    body.push(
      `    --${prefix}-text-subtle: ${lightDarkColor(lbText.subtle, dbText.subtle, prefix)};`,
    );
    body.push(
      `    --${prefix}-text-subtlest: ${lightDarkColor(lbText.subtlest, dbText.subtlest, prefix)};`,
    );
    if (lbBorders && dbBorders) {
      body.push(
        `    --${prefix}-border-decorative: ${lightDarkColor(lbBorders.decorative, dbBorders.decorative, prefix)};`,
      );
      body.push(
        `    --${prefix}-border-interactive: ${lightDarkColor(lbBorders.interactive, dbBorders.interactive, prefix)};`,
      );
      body.push(
        `    --${prefix}-border-critical: ${lightDarkColor(lbBorders.critical, dbBorders.critical, prefix)};`,
      );
    }

    // Distinction: emit in HC block only when HC needs it AND base
    // didn't already handle it. Base distinction inherits here.
    const needsBase = light.needsDistinction === true || dark.needsDistinction === true;
    const needsHc =
      light.needsDistinctionHighContrast === true || dark.needsDistinctionHighContrast === true;
    if (needsHc && !needsBase) {
      const decl = resolveDistinction(slug, true, distinction, prefix);
      if (decl) body.push(`    ${decl};`);
    }

    lines.push(`  .surface-${slug} {`);
    lines.push(...body);
    lines.push("  }");
  }

  lines.push("}");
  return lines.join("\n");
}

/**
 * Simulation class names are interpolated straight into CSS selectors,
 * so they must be a single valid CSS identifier — no spaces, no '.',
 * no special characters that would change the selector's meaning.
 * Throws with a clear message rather than silently emitting broken CSS.
 */
const SIM_CLASS_PATTERN = /^[a-zA-Z_-][a-zA-Z0-9_-]*$/;
function validateSimClass(name: string, option: string): void {
  if (!SIM_CLASS_PATTERN.test(name)) {
    throw new Error(
      `Invalid ${option}: ${JSON.stringify(name)}. ` +
        `Must be a single CSS class identifier matching ${SIM_CLASS_PATTERN}.`,
    );
  }
}

/**
 * Emit a class-triggered HC variant for demo/preview simulation.
 *
 * Uses `:where(.hc-simulate)` so the light-DOM rule keeps uniform (0,1,0)
 * specificity and never outranks real OS `@media (forced-colors: active)`.
 * Chromium's `:host-context()` is emitted in a separate rule block inside
 * `@media (forced-colors: none)` so Firefox and Safari never discard the
 * light-DOM simulation rule when encountering `:host-context()`.
 */
function generateHighContrastSimulation(
  output: SolverOutput,
  prefix: string,
  simClass: string,
  distinction?: DistinctionConfig,
): string | null {
  validateSimClass(simClass, "highContrastSimulationClass");
  const slugs = new Set<string>();
  for (const s of output.light.surfaces) {
    if (s.lightnessHighContrast !== undefined) slugs.add(s.slug);
  }
  for (const s of output.dark.surfaces) {
    if (s.lightnessHighContrast !== undefined) slugs.add(s.slug);
  }
  if (slugs.size === 0) return null;

  const lines: string[] = [`/* High contrast simulation — class-triggered for demo preview */`];
  const hostContextLines: string[] = [];

  for (const slug of slugs) {
    const light = output.light.surfaces.find((s) => s.slug === slug);
    const dark = output.dark.surfaces.find((s) => s.slug === slug);
    if (
      !light ||
      !dark ||
      light.lightnessHighContrast === undefined ||
      dark.lightnessHighContrast === undefined ||
      !light.textValuesHighContrast ||
      !dark.textValuesHighContrast
    ) {
      continue;
    }
    const [lb, db] = light.polarity === "inverted" ? [dark, light] : [light, dark];
    const lbL = lb.lightnessHighContrast!;
    const dbL = db.lightnessHighContrast!;
    const lbText = lb.textValuesHighContrast!;
    const dbText = db.textValuesHighContrast!;
    const lbBorders = lb.borderValuesHighContrast;
    const dbBorders = db.borderValuesHighContrast;

    const declarations: string[] = [
      `--${prefix}-surface: ${lightDarkColor(lbL, dbL, prefix)};`,
      `--${prefix}-text-high: ${lightDarkColor(lbText.high, dbText.high, prefix)};`,
      `--${prefix}-text-strong: ${lightDarkColor(lbText.strong, dbText.strong, prefix)};`,
      `--${prefix}-text-subtle: ${lightDarkColor(lbText.subtle, dbText.subtle, prefix)};`,
      `--${prefix}-text-subtlest: ${lightDarkColor(lbText.subtlest, dbText.subtlest, prefix)};`,
    ];
    if (lbBorders && dbBorders) {
      declarations.push(
        `--${prefix}-border-decorative: ${lightDarkColor(lbBorders.decorative, dbBorders.decorative, prefix)};`,
      );
      declarations.push(
        `--${prefix}-border-interactive: ${lightDarkColor(lbBorders.interactive, dbBorders.interactive, prefix)};`,
      );
      declarations.push(
        `--${prefix}-border-critical: ${lightDarkColor(lbBorders.critical, dbBorders.critical, prefix)};`,
      );
    }

    // Distinction: same rule as the media-query HC block.
    const needsBase = light.needsDistinction === true || dark.needsDistinction === true;
    const needsHc =
      light.needsDistinctionHighContrast === true || dark.needsDistinctionHighContrast === true;
    if (needsHc && !needsBase) {
      const decl = resolveDistinction(slug, true, distinction, prefix);
      if (decl) declarations.push(`${decl};`);
    }

    lines.push(`:where(.${simClass}) .surface-${slug}, .surface-${slug}:where(.${simClass}) {`);
    for (const d of declarations) lines.push(`  ${d}`);
    lines.push("}");

    hostContextLines.push(`  :host-context(.${simClass}) .surface-${slug} {`);
    for (const d of declarations) hostContextLines.push(`    ${d}`);
    hostContextLines.push("  }");
  }

  if (hostContextLines.length > 0) {
    lines.push("@media (forced-colors: none) {");
    lines.push(...hostContextLines);
    lines.push("}");
  }

  return lines.join("\n");
}

/**
 * Build the forced-colors declaration body for a surface, given its
 * role and distinction state. Shared between the media-query block and
 * the simulation class.
 */
function forcedColorsBody(
  slug: string,
  role: SurfaceRole | undefined,
  needsDistinction: boolean,
  isInverted: boolean,
  distinction: DistinctionConfig | undefined,
  prefix: string,
  indent: string,
): string[] {
  const mapping = forcedColorsForRole(role);
  const body: string[] = [];
  body.push(`${indent}--${prefix}-surface: ${mapping.bg};`);

  body.push(`${indent}--${prefix}-text-high: ${mapping.fg};`);
  body.push(`${indent}--${prefix}-text-strong: ${mapping.fg};`);
  body.push(`${indent}--${prefix}-text-subtle: ${mapping.fg};`);
  body.push(`${indent}--${prefix}-text-subtlest: ${mapping.fg};`);

  // Role-independent: links always get LinkText, disabled always GrayText.
  body.push(`${indent}--${prefix}-text-link: LinkText;`);
  body.push(`${indent}--${prefix}-text-disabled: GrayText;`);

  // Border tokens: decorative + critical use CanvasText so they contrast
  // against Canvas; interactive uses ButtonBorder when applicable.
  const borderPrimary = mapping.border ?? "CanvasText";
  body.push(`${indent}--${prefix}-border-decorative: CanvasText;`);
  body.push(`${indent}--${prefix}-border-interactive: ${borderPrimary};`);
  body.push(`${indent}--${prefix}-border-critical: CanvasText;`);

  // Replace box-shadow inset distinction (and polarity inversion, which
  // forced-colors collapses onto Canvas) with a real 1px border, because
  // real UA forced-colors strips box-shadow to none.
  const fcDistinction = resolveForcedColorsDistinction(
    slug,
    needsDistinction,
    role,
    isInverted,
    distinction,
    prefix,
  );
  for (const decl of fcDistinction) {
    body.push(`${indent}${decl}`);
  }

  return body;
}

function alertMarkBody(prefix: string, indent: string): string[] {
  return [
    `${indent}--${prefix}-surface: Mark;`,
    `${indent}--${prefix}-text-high: MarkText;`,
    `${indent}--${prefix}-text-strong: MarkText;`,
    `${indent}--${prefix}-text-subtle: MarkText;`,
    `${indent}--${prefix}-text-subtlest: MarkText;`,
    `${indent}--${prefix}-border-decorative: MarkText;`,
    `${indent}--${prefix}-border-interactive: MarkText;`,
    `${indent}--${prefix}-border-critical: MarkText;`,
  ];
}

function surfaceNeedsDistinction(
  light: SolvedSurface | undefined,
  dark: SolvedSurface | undefined,
): boolean {
  return (
    light?.needsDistinction === true ||
    dark?.needsDistinction === true ||
    light?.needsDistinctionHighContrast === true ||
    dark?.needsDistinctionHighContrast === true
  );
}

function generateForcedColors(
  output: SolverOutput,
  prefix: string,
  distinction?: DistinctionConfig,
): string {
  const lines: string[] = [
    "/* Forced colors — cede to OS palette per surface role */",
    "@media (forced-colors: active) {",
  ];

  // One rule per surface slug. Use the light-mode solved surface as
  // the source of role (role is mode-invariant).
  const slugs = new Set<string>();
  for (const s of output.light.surfaces) slugs.add(s.slug);
  for (const s of output.dark.surfaces) slugs.add(s.slug);

  const alertSlugs: string[] = [];

  for (const slug of slugs) {
    const light = output.light.surfaces.find((s) => s.slug === slug);
    const dark = output.dark.surfaces.find((s) => s.slug === slug);
    if (!light) continue;
    if (light.role === "alert") alertSlugs.push(slug);
    lines.push(`  .surface-${slug} {`);
    lines.push(
      ...forcedColorsBody(
        slug,
        light.role,
        surfaceNeedsDistinction(light, dark),
        light.polarity === "inverted",
        distinction,
        prefix,
        "    ",
      ),
    );
    lines.push("  }");
  }

  if (alertSlugs.length > 0) {
    lines.push("  @supports (color: Mark) and (color: MarkText) {");
    for (const slug of alertSlugs) {
      lines.push(`    .surface-${slug} {`);
      lines.push(...alertMarkBody(prefix, "      "));
      lines.push("    }");
    }
    lines.push("  }");
  }

  // Native [disabled] receives GrayText from the UA stylesheet;
  // [aria-disabled="true"] does not, so map it explicitly here.
  lines.push('  [aria-disabled="true"] {');
  lines.push("    color: GrayText;");
  lines.push("    border-color: GrayText;");
  lines.push("  }");

  lines.push("}");
  return lines.join("\n");
}

/**
 * Emit a class-triggered forced-colors variant for demo/preview
 * simulation. Uses `:where(.fc-simulate)` for uniform (0,1,0) specificity
 * and splits `:host-context()` into a separate rule block so Firefox and
 * Safari do not discard the light-DOM rules.
 */
function generateForcedColorsSimulation(
  output: SolverOutput,
  prefix: string,
  simClass: string,
  distinction?: DistinctionConfig,
): string | null {
  validateSimClass(simClass, "forcedColorsSimulationClass");
  const slugs = new Set<string>();
  for (const s of output.light.surfaces) slugs.add(s.slug);
  for (const s of output.dark.surfaces) slugs.add(s.slug);
  if (slugs.size === 0) return null;

  const lines: string[] = ["/* Forced colors simulation — class-triggered for demo preview */"];
  const hostContextLines: string[] = [];
  const alertSlugs: string[] = [];

  for (const slug of slugs) {
    const light = output.light.surfaces.find((s) => s.slug === slug);
    const dark = output.dark.surfaces.find((s) => s.slug === slug);
    if (!light) continue;
    if (light.role === "alert") alertSlugs.push(slug);
    const needs = surfaceNeedsDistinction(light, dark);

    const isInverted = light.polarity === "inverted";

    lines.push(`:where(.${simClass}) .surface-${slug}, .surface-${slug}:where(.${simClass}) {`);
    lines.push(...forcedColorsBody(slug, light.role, needs, isInverted, distinction, prefix, "  "));
    lines.push("}");

    hostContextLines.push(`  :host-context(.${simClass}) .surface-${slug} {`);
    hostContextLines.push(
      ...forcedColorsBody(slug, light.role, needs, isInverted, distinction, prefix, "    "),
    );
    hostContextLines.push("  }");
  }

  if (alertSlugs.length > 0) {
    lines.push("@supports (color: Mark) and (color: MarkText) {");
    for (const slug of alertSlugs) {
      lines.push(`  :where(.${simClass}) .surface-${slug}, .surface-${slug}:where(.${simClass}) {`);
      lines.push(...alertMarkBody(prefix, "    "));
      lines.push("  }");
    }
    lines.push("}");

    hostContextLines.push("  @supports (color: Mark) and (color: MarkText) {");
    for (const slug of alertSlugs) {
      hostContextLines.push(`    :host-context(.${simClass}) .surface-${slug} {`);
      hostContextLines.push(...alertMarkBody(prefix, "      "));
      hostContextLines.push("    }");
    }
    hostContextLines.push("  }");
  }

  lines.push(
    `:where(.${simClass}) [aria-disabled="true"], [aria-disabled="true"]:where(.${simClass}) {`,
  );
  lines.push("  color: GrayText;");
  lines.push("  border-color: GrayText;");
  lines.push("}");

  hostContextLines.push(`  :host-context(.${simClass}) [aria-disabled="true"] {`);
  hostContextLines.push("    color: GrayText;");
  hostContextLines.push("    border-color: GrayText;");
  hostContextLines.push("  }");

  if (hostContextLines.length > 0) {
    lines.push("@media (forced-colors: none) {");
    lines.push(...hostContextLines);
    lines.push("}");
  }

  return lines.join("\n");
}

/** Parse a key color to oklch hue and chroma. */
export function parseKeyColor(color: string): { hue: number; chroma: number } | null {
  const parsed = parse(color);
  if (!parsed) return null;
  const oklch = toOklch(parsed);
  return {
    hue: (oklch as unknown as { h?: number }).h ?? 0,
    chroma: (oklch as unknown as { c?: number }).c ?? 0,
  };
}

/** Convert oklch components to a hex string. */
export function formatOklchHex(l: number, c: number, h: number): string {
  return formatHex({ mode: "oklch", l, c, h }) ?? "#000000";
}

/** Generate key color primitive variables for the root block. */
function generateKeyColorPrimitives(prefix: string, keyColors: Record<string, string>): string {
  const lines: string[] = [];
  for (const [name, value] of Object.entries(keyColors)) {
    const parsed = parseKeyColor(value);
    if (!parsed) continue;
    lines.push(`  --${prefix}-key-${name}-hue: ${parsed.hue.toFixed(4)};`);
    lines.push(`  --${prefix}-key-${name}-chroma: ${parsed.chroma.toFixed(4)};`);
  }
  return lines.length > 0 ? "\n" + lines.join("\n") : "";
}

/**
 * Generate .hue-* utility classes from key colors.
 * These override atmosphere (hue/chroma) without touching lightness.
 * Per the composition algebra: M(Sigma) -> <H_brand, C_brand, L>
 */
function generateHueUtilities(prefix: string, keyColors: Record<string, string>): string {
  const lines: string[] = ["/* Hue utilities — atmosphere modifiers */"];
  for (const name of Object.keys(keyColors)) {
    lines.push(`.hue-${name} {
  --${prefix}-hue: var(--${prefix}-key-${name}-hue);
  --${prefix}-chroma: var(--${prefix}-key-${name}-chroma);
}`);
  }
  return lines.join("\n\n");
}
