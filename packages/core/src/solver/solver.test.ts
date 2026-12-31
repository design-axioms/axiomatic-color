import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../defaults.ts";
import { generateCSS } from "../generator/css.ts";
import { contrastForPair, contrastWithChroma, safetyMarginForChroma } from "../math.ts";
import type {
  BorderTargets,
  Mode,
  SolvedBorderValues,
  SolvedSurface,
  SolverConfig,
} from "../types.ts";
import { solve } from "./index.ts";

/**
 * Rich config fixture — exercises multiple key colors, status surfaces
 * with independent hues, and a wider surface ladder than the default.
 */
const RICH_CONFIG: SolverConfig = {
  scale: {
    page: {
      light: [0.975, 0.955, 0.92, 0.88, 0.82, 0.75, 0.65, 0.55, 0.4, 0.25],
      dark: [0.1, 0.15, 0.22, 0.3, 0.38, 0.48, 0.58, 0.68, 0.78, 0.88],
      highContrast: {
        light: [0.99, 0.982, 0.968, 0.952, 0.928, 0.9, 0.86, 0.82, 0.76, 0.7],
        dark: [0.04, 0.06, 0.088, 0.12, 0.152, 0.192, 0.232, 0.272, 0.312, 0.352],
      },
    },
    inverted: {
      light: [0.1, 0.08, 0.06, 0.04, 0.02],
      dark: [0.9, 0.92, 0.94, 0.96, 0.98],
      // Inverted HC scale lets us verify the branch swap under HC.
      highContrast: {
        light: [0.04, 0.03, 0.02, 0.01, 0],
        dark: [0.96, 0.97, 0.98, 0.99, 1],
      },
    },
  },
  surfaces: {
    page: {
      page: { position: 0, label: "Page" },
      workspace: { position: 1, label: "Workspace" },
      card: {
        position: 2,
        label: "Card",
        states: {
          hover: { positionOffset: 1 },
          active: { positionOffset: 2 },
        },
      },
      input: { position: 3, label: "Input" },
      "action-soft": {
        position: 4,
        label: "Soft Action",
        hue: "brand",
        targetChroma: 0.08,
        states: {
          hover: { positionOffset: 1 },
          active: { positionOffset: 2 },
        },
      },
      success: {
        position: 2,
        label: "Success",
        hue: "success",
        targetChroma: 0.08,
        role: "alert",
      },
      warning: {
        position: 2,
        label: "Warning",
        hue: "warning",
        targetChroma: 0.1,
        role: "alert",
      },
      error: {
        position: 2,
        label: "Error",
        hue: "error",
        targetChroma: 0.12,
        role: "alert",
      },
    },
    inverted: {
      spotlight: { position: 0, label: "Spotlight" },
    },
  },
  keyColors: {
    brand: "#6e56cf",
    success: "#22c55e",
    warning: "#eab308",
    error: "#ef4444",
  },
  borderTargets: { decorative: 10, interactive: 30, critical: 80 },
  options: { prefix: "axm", selector: ":root" },
};

const MAX_QUANTIZATION_OVERSHOOT = 0.75;

function assertBorderVariantFit(
  mode: Mode,
  surface: SolvedSurface,
  surfaceL: number,
  borders: SolvedBorderValues,
  unmetBorderTiers: readonly string[],
  targets: BorderTargets,
  checkProgression: boolean,
): void {
  const usesDark =
    (surface.polarity === "page" && mode === "light") ||
    (surface.polarity === "inverted" && mode === "dark");
  const extreme = usesDark ? 0 : 1;
  const ceiling = contrastForPair(extreme, surfaceL);
  const margin = safetyMarginForChroma(surface.chroma ?? 0);

  const achieved: Record<keyof BorderTargets, number> = {
    decorative: contrastForPair(borders.decorative, surfaceL),
    interactive: contrastForPair(borders.interactive, surfaceL),
    critical: contrastForPair(borders.critical, surfaceL),
  };
  const expectedUnmet: string[] = [];

  for (const tier of ["decorative", "interactive", "critical"] as const) {
    const borderL = borders[tier];
    const adjustedTarget = targets[tier] + margin;
    if (usesDark) {
      expect(borderL).toBeLessThanOrEqual(surfaceL);
    } else {
      expect(borderL).toBeGreaterThanOrEqual(surfaceL);
    }

    if (adjustedTarget <= ceiling) {
      // No undershoot: always meets target + chroma safety margin.
      expect(achieved[tier]).toBeGreaterThanOrEqual(adjustedTarget);
      // No overshoot: stays within one 8-bit sRGB gray quantization step (<= 0.67 Lc).
      expect(achieved[tier]).toBeLessThanOrEqual(adjustedTarget + MAX_QUANTIZATION_OVERSHOOT);
    } else {
      // Unmeetable in this polarity direction: saturates at the directional extreme.
      expect(borderL).toBe(extreme);
      expect(achieved[tier]).toBe(ceiling);
      expectedUnmet.push(tier);
    }
  }

  expect(unmetBorderTiers).toEqual(expectedUnmet);
  if (checkProgression) {
    expect(achieved.decorative).toBeLessThan(achieved.interactive);
    expect(achieved.interactive).toBeLessThan(achieved.critical);
  }
}

function assertSurfaceBordersFit(
  mode: Mode,
  surface: SolvedSurface,
  targets: BorderTargets,
  checkProgression = false,
): void {
  assertBorderVariantFit(
    mode,
    surface,
    surface.lightness,
    surface.borderValues!,
    surface.diagnostics?.unmetBorderTiers ?? [],
    targets,
    checkProgression,
  );
  if (surface.lightnessHighContrast !== undefined && surface.borderValuesHighContrast) {
    assertBorderVariantFit(
      mode,
      surface,
      surface.lightnessHighContrast,
      surface.borderValuesHighContrast,
      surface.diagnosticsHighContrast?.unmetBorderTiers ?? [],
      targets,
      checkProgression,
    );
  }
}

describe("solver", () => {
  const output = solve(DEFAULT_CONFIG);

  it("solves both modes independently", () => {
    expect(output.light.mode).toBe("light");
    expect(output.dark.mode).toBe("dark");
    expect(output.light.surfaces.length).toBeGreaterThan(0);
    expect(output.dark.surfaces.length).toBeGreaterThan(0);
  });

  it("places all default surfaces", () => {
    const slugs = output.light.surfaces.map((s) => s.slug);
    expect(slugs).toContain("page");
    expect(slugs).toContain("workspace");
    expect(slugs).toContain("card");
    expect(slugs).toContain("action");
    expect(slugs).toContain("spotlight");
  });

  it("places page-polarity surfaces in the light range (light mode)", () => {
    const pageSurfaces = output.light.surfaces.filter((s) => s.polarity === "page");
    for (const s of pageSurfaces) {
      expect(s.lightness).toBeGreaterThanOrEqual(0.85);
      expect(s.lightness).toBeLessThanOrEqual(1.0);
    }
  });

  it("places page-polarity surfaces in the dark range (dark mode)", () => {
    const pageSurfaces = output.dark.surfaces.filter((s) => s.polarity === "page");
    for (const s of pageSurfaces) {
      expect(s.lightness).toBeGreaterThanOrEqual(0.05);
      expect(s.lightness).toBeLessThanOrEqual(0.45);
    }
  });

  it("places inverted surfaces on the opposite ladder", () => {
    const spotlight = output.light.surfaces.find((s) => s.slug === "spotlight");
    expect(spotlight).toBeDefined();
    expect(spotlight!.polarity).toBe("inverted");
    // Inverted in light mode should be dark
    expect(spotlight!.lightness).toBeLessThan(0.2);
  });

  it("classifies cross-polarity pairs as guarantee", () => {
    const crossPol = output.light.composition.filter((c) => c.tier === "guarantee");
    expect(crossPol.length).toBeGreaterThan(0);
    for (const c of crossPol) {
      expect(c.interContrast).toBeGreaterThan(50);
    }
  });

  it("classifies same-polarity pairs as enhancement", () => {
    const samePol = output.light.composition.filter((c) => c.tier === "enhancement");
    expect(samePol.length).toBeGreaterThan(0);
  });

  it("pre-solves text values for each surface", () => {
    for (const surface of output.light.surfaces) {
      expect(surface.textValues.high).toBeDefined();
      expect(surface.textValues.strong).toBeDefined();
      expect(surface.textValues.subtle).toBeDefined();
      expect(surface.textValues.subtlest).toBeDefined();
    }
  });

  it("produces text values that achieve contrast targets", () => {
    // Check subtlest grade (75) — the one most surfaces can hit
    // Skip surfaces that already report unmet subtlest grades
    for (const surface of output.dark.surfaces) {
      if (surface.diagnostics?.unmetTextGrades.includes("subtlest")) continue;
      const achieved = contrastForPair(surface.textValues.subtlest, surface.lightness);
      // Allow some slack for safety margins and rounding
      expect(achieved).toBeGreaterThan(70);
    }
  });

  it("solves card states (hover, active)", () => {
    const card = output.light.surfaces.find((s) => s.slug === "card");
    expect(card).toBeDefined();
    expect(card!.states).toBeDefined();
    expect(card!.states!["hover"]).toBeDefined();
    expect(card!.states!["active"]).toBeDefined();
  });

  it("pre-solves border values for each surface", () => {
    for (const surface of output.light.surfaces) {
      expect(surface.borderValues).toBeDefined();
      expect(surface.borderValues!.decorative).toBeDefined();
      expect(surface.borderValues!.interactive).toBeDefined();
      expect(surface.borderValues!.critical).toBeDefined();
    }
  });

  it("border values hit their APCA targets without undershoot or overshoot across polarities, modes, and HC", () => {
    const targets = DEFAULT_CONFIG.borderTargets!;

    for (const mode of ["light", "dark"] as const) {
      for (const surface of output[mode].surfaces) {
        assertSurfaceBordersFit(mode, surface, targets, true);
      }
    }

    // Explicit regression check for the L = 0.5 clamp (previously +75.3 Lc on light page,
    // +21.8 Lc on dark page for the 10 Lc decorative target).
    const lightPage = output.light.surfaces.find((s) => s.slug === "page")!;
    const darkPage = output.dark.surfaces.find((s) => s.slug === "page")!;
    expect(lightPage.borderValues!.decorative).toBeGreaterThan(0.5);
    expect(lightPage.borderValues!.interactive).toBeGreaterThan(0.5);
    expect(darkPage.borderValues!.decorative).toBeLessThan(0.5);
  });

  it("reports unmet border tiers against attainable directional contrast in base and HC paths", () => {
    const targets = { decorative: 10, interactive: 30, critical: 80 };
    const constrained = solve({
      ...DEFAULT_CONFIG,
      scale: {
        ...DEFAULT_CONFIG.scale,
        page: {
          // On light page L = 0.5, dark foreground ceiling is ~24.0 Lc while opposite-polarity
          // textCeiling(0.5) is ~85.4 Lc. On dark page L = 0.85, light foreground ceiling is ~29.0 Lc
          // while textCeiling(0.85) is ~77.6 Lc.
          light: [0.5],
          dark: [0.85],
          highContrast: {
            light: [0.5],
            dark: [0.85],
          },
        },
        inverted: {
          light: [0.85],
          dark: [0.5],
          highContrast: {
            light: [0.85],
            dark: [0.5],
          },
        },
      },
      surfaces: {
        page: {
          page: { position: 0, label: "Page" },
        },
        inverted: {
          spotlight: { position: 0, label: "Spotlight" },
        },
      },
      borderTargets: targets,
    });

    const lightPage = constrained.light.surfaces.find((s) => s.slug === "page")!;
    expect(lightPage.borderValues!.critical).toBe(0);
    expect(contrastForPair(lightPage.borderValues!.critical, 0.5)).toBeCloseTo(24.0, 0);
    expect(lightPage.diagnostics?.unmetBorderTiers).toEqual(["interactive", "critical"]);
    expect(lightPage.diagnosticsHighContrast?.unmetBorderTiers).toEqual([
      "interactive",
      "critical",
    ]);
    assertSurfaceBordersFit("light", lightPage, targets);

    const darkPage = constrained.dark.surfaces.find((s) => s.slug === "page")!;
    expect(darkPage.borderValues!.critical).toBe(1);
    expect(darkPage.diagnostics?.unmetBorderTiers).toEqual(["interactive", "critical"]);
    expect(darkPage.diagnosticsHighContrast?.unmetBorderTiers).toEqual(["interactive", "critical"]);
    assertSurfaceBordersFit("dark", darkPage, targets);

    const lightSpotlight = constrained.light.surfaces.find((s) => s.slug === "spotlight")!;
    expect(lightSpotlight.borderValues!.critical).toBe(1);
    expect(lightSpotlight.diagnostics?.unmetBorderTiers).toEqual(["interactive", "critical"]);
    expect(lightSpotlight.diagnosticsHighContrast?.unmetBorderTiers).toEqual([
      "interactive",
      "critical",
    ]);
    assertSurfaceBordersFit("light", lightSpotlight, targets);

    const darkSpotlight = constrained.dark.surfaces.find((s) => s.slug === "spotlight")!;
    expect(darkSpotlight.borderValues!.critical).toBe(0);
    expect(darkSpotlight.diagnostics?.unmetBorderTiers).toEqual(["interactive", "critical"]);
    expect(darkSpotlight.diagnosticsHighContrast?.unmetBorderTiers).toEqual([
      "interactive",
      "critical",
    ]);
    assertSurfaceBordersFit("dark", darkSpotlight, targets);
  });

  it("handles sub-floor APCA border targets without collapsing to zero and preserves zero targets", () => {
    const subFloor = solve({
      ...DEFAULT_CONFIG,
      borderTargets: { decorative: 5, interactive: 30, critical: 80 },
    });

    // APCA-W3 clips raw contrast below loClip = 0.1 (~7.3–7.9 Lc) to 0.
    // A positive sub-floor target must land on the first non-zero quantized step,
    // never on 0 Lc and never overshooting past the APCA clip floor.
    for (const mode of ["light", "dark"] as const) {
      for (const slug of ["page", "workspace", "spotlight"] as const) {
        const surface = subFloor[mode].surfaces.find((s) => s.slug === slug)!;
        const apca = contrastForPair(surface.borderValues!.decorative, surface.lightness);
        expect(apca).toBeGreaterThanOrEqual(7.3);
        expect(apca).toBeLessThanOrEqual(8.0);
      }
    }

    const zeroTarget = solve({
      ...DEFAULT_CONFIG,
      borderTargets: { decorative: 0, interactive: 30, critical: 80 },
    });
    const lightPage = zeroTarget.light.surfaces.find((s) => s.slug === "page")!;
    const darkPage = zeroTarget.dark.surfaces.find((s) => s.slug === "page")!;
    expect(lightPage.borderValues!.decorative).toBe(lightPage.lightness);
    expect(darkPage.borderValues!.decorative).toBe(darkPage.lightness);
  });

  it("fits custom high-contrast accessibility border targets without undershoot or overshoot", () => {
    const hcTargets = { decorative: 25, interactive: 60, critical: 90 };
    const custom = solve({
      ...DEFAULT_CONFIG,
      accessibility: { borderTargets: hcTargets },
    });

    for (const mode of ["light", "dark"] as const) {
      const page = custom[mode].surfaces.find((s) => s.slug === "page")!;
      for (const tier of ["decorative", "interactive", "critical"] as const) {
        const achieved = contrastForPair(
          page.borderValuesHighContrast![tier],
          page.lightnessHighContrast!,
        );
        expect(achieved).toBeGreaterThanOrEqual(hcTargets[tier]);
        expect(achieved).toBeLessThanOrEqual(hcTargets[tier] + 0.75);
      }
    }
  });

  it("chromatic border safety margin keeps tapered borders at or above target", () => {
    const targets = DEFAULT_CONFIG.borderTargets!;
    for (const mode of ["light", "dark"] as const) {
      const action = output[mode].surfaces.find((s) => s.slug === "action")!;
      const chroma = action.chroma ?? 0;
      const hue = action.hue ?? 0;
      const surfaceTaper = chroma * (1 - Math.abs(2 * action.lightness - 1));
      for (const tier of ["decorative", "interactive", "critical"] as const) {
        const borderL = action.borderValues![tier];
        const borderTaper = chroma * (1 - Math.abs(2 * borderL - 1));
        const chromatic = contrastWithChroma(
          borderL,
          borderTaper,
          hue,
          action.lightness,
          surfaceTaper,
          hue,
        );
        expect(chromatic).toBeGreaterThanOrEqual(targets[tier]);
      }
    }
  });

  it("reports unmet text grades on constrained surfaces", () => {
    // Card/Action in light mode have ceilings below 108 — high should be flagged
    const card = output.light.surfaces.find((s) => s.slug === "card");
    expect(card!.diagnostics).toBeDefined();
    expect(card!.diagnostics!.unmetTextGrades).toContain("high");
    expect(card!.diagnostics!.unmetTextGrades).toContain("strong");
  });

  it("spotlight has fewer unmet grades than page-polarity surfaces", () => {
    // Spotlight (inverted, L~0.10) has a higher ceiling (~108) than
    // page-polarity surfaces (~101 at best). Even spotlight can't quite
    // hit the 100 target for "high", but it meets more grades overall.
    const spotlight = output.light.surfaces.find((s) => s.slug === "spotlight");
    const card = output.light.surfaces.find((s) => s.slug === "card");
    const spotlightUnmet = spotlight!.diagnostics?.unmetTextGrades ?? [];
    const cardUnmet = card!.diagnostics?.unmetTextGrades ?? [];
    expect(spotlightUnmet.length).toBeLessThan(cardUnmet.length);
  });

  it("safety margin covers taper-induced APCA delta", () => {
    // Regression test: the APCA delta between achromatic and tapered-chromatic
    // contrast must be within the safety margin budget.
    // Worst case: Action surface dark mode (tapered C=0.096, H=288 purple).
    const action = output.dark.surfaces.find((s) => s.slug === "action");
    const taperFactor = 1 - Math.abs(2 * action!.lightness - 1);
    const taperedChroma = (action!.chroma ?? 0) * taperFactor;
    const hue = action!.hue ?? 0;

    const achromatic = contrastForPair(action!.textValues.high, action!.lightness);
    const chromatic = contrastWithChroma(
      action!.textValues.high,
      0,
      0,
      action!.lightness,
      taperedChroma,
      hue,
    );

    // Delta must be less than the safety margin (3.4 pts for C=0.12)
    expect(Math.abs(achromatic - chromatic)).toBeLessThan(3.4);
  });

  it("propagates role from SurfaceConfig to SolvedSurface", () => {
    const page = output.light.surfaces.find((s) => s.slug === "page");
    const action = output.light.surfaces.find((s) => s.slug === "action");
    const spotlightAction = output.light.surfaces.find((s) => s.slug === "spotlight-action");

    expect(page!.role).toBe("surface");
    expect(action!.role).toBe("interactive");
    expect(spotlightAction!.role).toBe("interactive");
  });

  it("emits a forced-colors media block", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    expect(css).toContain("@media (forced-colors: active)");
  });

  it("maps surface role to Canvas/CanvasText under forced-colors", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    // .surface-page is role: "surface" → Canvas + CanvasText
    const fcStart = css.indexOf("@media (forced-colors: active)");
    expect(fcStart).toBeGreaterThan(0);
    const block = css.slice(fcStart);
    expect(block).toMatch(/\.surface-page \{[\s\S]*?--axm-surface: Canvas;/);
    expect(block).toMatch(/\.surface-page \{[\s\S]*?--axm-text-high: CanvasText;/);
  });

  it("maps interactive role to ButtonFace/ButtonText/ButtonBorder", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    const block = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(block).toMatch(/\.surface-action \{[\s\S]*?--axm-surface: ButtonFace;/);
    expect(block).toMatch(/\.surface-action \{[\s\S]*?--axm-text-high: ButtonText;/);
    expect(block).toMatch(/\.surface-action \{[\s\S]*?--axm-border-interactive: ButtonBorder;/);
  });

  it("replaces inset box-shadow distinction with a real 1px border under forced-colors", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    const block = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(block).toMatch(
      /\.surface-workspace \{[\s\S]*?box-shadow: none;[\s\S]*?border: 1px solid var\(--axm-border-decorative, CanvasText\);/,
    );
    expect(block).toMatch(
      /\.surface-action \{[\s\S]*?box-shadow: none;[\s\S]*?border: 1px solid var\(--axm-border-interactive, ButtonBorder\);/,
    );
    // Outermost page does not need distinction
    const pageRule = block.match(/\.surface-page \{[^}]+\}/)?.[0];
    expect(pageRule).toBeDefined();
    expect(pageRule).not.toMatch(/border: 1px solid/);

    // Explicit opt-out or mechanism: "border" does not emit redundant replacement
    const optedOut = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      distinction: { overrides: { workspace: false } },
    });
    const optedOutBlock = optedOut.slice(optedOut.indexOf("@media (forced-colors: active)"));
    const workspaceRule = optedOutBlock.match(/\.surface-workspace \{[^}]+\}/)?.[0];
    expect(workspaceRule).not.toMatch(/border: 1px solid/);
  });

  it('maps [aria-disabled="true"] to GrayText under forced-colors', () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    const block = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(block).toMatch(
      /\[aria-disabled="true"\] \{\s*color: GrayText;\s*border-color: GrayText;\s*\}/,
    );
  });

  it("does not bake transition: background onto surface classes", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    expect(css).not.toMatch(/transition:\s*background/);
  });

  it("uses uniform (0,1,0) :where() selectors for state variants so regimes always win", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    expect(css).toContain(".surface-card:where(:hover)");
    expect(css).toContain(".surface-card:where(:active)");
    expect(css).not.toMatch(/\.surface-card:hover\b/);
    expect(css).not.toMatch(/\.surface-card:active\b/);
  });

  it("supports opt-in ordered @layer emission", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      highContrastSimulationClass: "hc-simulate",
      forcedColorsSimulationClass: "fc-simulate",
      layer: true,
    });
    expect(css).toMatch(
      /^@layer axm\.tokens, axm\.surfaces, axm\.states, axm\.utilities, axm\.sim, axm\.regimes;/,
    );
    expect(css).toContain("@layer axm.tokens {");
    expect(css).toContain("@layer axm.surfaces {");
    expect(css).toContain("@layer axm.states {");
    expect(css).toContain("@layer axm.utilities {");
    expect(css).toContain("@layer axm.sim {");
    expect(css).toContain("@layer axm.regimes {");

    const custom = generateCSS(output, { ...DEFAULT_CONFIG.options, layer: "design.color" });
    expect(custom).toMatch(
      /^@layer design\.color\.tokens, design\.color\.surfaces, design\.color\.states, design\.color\.utilities, design\.color\.sim, design\.color\.regimes;/,
    );

    expect(() => generateCSS(output, { ...DEFAULT_CONFIG.options, layer: "bad layer!" })).toThrow(
      /Invalid layer/,
    );
  });

  it("emits LinkText and GrayText tokens in every forced-colors block", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    // LinkText and GrayText are role-independent: every surface gets them.
    expect(css).toMatch(/--axm-text-link: LinkText;/);
    expect(css).toMatch(/--axm-text-disabled: GrayText;/);
  });

  it("emits .text-link and .text-disabled utilities", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    expect(css).toMatch(/\.text-link \{[^}]*--axm-text-link/);
    expect(css).toMatch(/\.text-disabled \{[^}]*--axm-text-disabled/);
  });

  it("emits prefers-contrast HC block for surfaces with HC scale", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    // Page polarity has HC scale in defaults; inverted does not.
    expect(css).toContain("@media (prefers-contrast: more), (prefers-contrast: custom)");
    const hcBlock = css.match(/@media \(prefers-contrast[\s\S]*?\n\}/)?.[0];
    expect(hcBlock).toBeDefined();
    expect(hcBlock).toMatch(/\.surface-page \{/);
    expect(hcBlock).toMatch(/\.surface-card \{/);
    // Inverted surfaces have no HC scale, so they're not in the block.
    expect(hcBlock).not.toMatch(/\.surface-spotlight \{/);
  });

  it("HC block comes before forced-colors in emission order", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    const hcIdx = css.indexOf("@media (prefers-contrast:");
    const fcIdx = css.indexOf("@media (forced-colors:");
    expect(hcIdx).toBeGreaterThan(0);
    expect(fcIdx).toBeGreaterThan(hcIdx);
  });

  it("populates lightnessHighContrast on surfaces with HC scale", () => {
    const page = output.light.surfaces.find((s) => s.slug === "page");
    const spotlight = output.light.surfaces.find((s) => s.slug === "spotlight");
    expect(page!.lightnessHighContrast).toBeDefined();
    expect(page!.textValuesHighContrast).toBeDefined();
    // Inverted has no HC scale, so no companion fields.
    expect(spotlight!.lightnessHighContrast).toBeUndefined();
  });

  it("HC scale pushes page.light toward brighter extremes", () => {
    const page = output.light.surfaces.find((s) => s.slug === "page");
    // Base light page L = 0.975; HC pushes toward 1.
    expect(page!.lightnessHighContrast!).toBeGreaterThan(page!.lightness);
  });

  it("HC scale pushes page.dark toward darker extremes", () => {
    const page = output.dark.surfaces.find((s) => s.slug === "page");
    // Base dark page L = 0.1; HC pushes toward 0.
    expect(page!.lightnessHighContrast!).toBeLessThan(page!.lightness);
  });

  it("emits class-triggered HC simulation with :host-context() split into its own rule", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      highContrastSimulationClass: "hc-simulate",
    });
    // Light-DOM selectors use :where() for (0,1,0) specificity and are NEVER
    // comma-grouped with :host-context() (which invalidates the whole rule in
    // Firefox and Safari).
    expect(css).toContain(":where(.hc-simulate) .surface-page, .surface-page:where(.hc-simulate)");
    expect(css).toContain(":host-context(.hc-simulate) .surface-page");
    for (const line of css.split("\n")) {
      if (line.includes(":host-context(")) {
        expect(line).not.toContain(":where(.hc-simulate)");
      }
    }
    // Simulation rules precede real OS media queries so OS preferences win.
    expect(css.indexOf(":where(.hc-simulate)")).toBeLessThan(
      css.indexOf("@media (prefers-contrast:"),
    );
  });

  it("omits simulation block when highContrastSimulationClass is unset", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    expect(css).not.toMatch(/\.hc-simulate/);
    expect(css).not.toMatch(/:host-context/);
  });

  it("emits class-triggered forced-colors simulation with :host-context() split into its own rule", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      forcedColorsSimulationClass: "fc-simulate",
    });
    expect(css).toContain(":where(.fc-simulate) .surface-page, .surface-page:where(.fc-simulate)");
    expect(css).toContain(":host-context(.fc-simulate) .surface-page");
    for (const line of css.split("\n")) {
      if (line.includes(":host-context(")) {
        expect(line).not.toContain(":where(.fc-simulate)");
      }
    }
    const block = css.match(/:where\(\.fc-simulate\) \.surface-page[\s\S]*?\n\}/)?.[0];
    expect(block).toBeDefined();
    expect(block).toContain("--axm-surface: Canvas");
    expect(block).toContain("--axm-text-high: CanvasText");
    expect(block).toContain("--axm-text-link: LinkText");
    expect(block).toContain("--axm-text-disabled: GrayText");
    expect(css).toContain(':where(.fc-simulate) [aria-disabled="true"]');
    expect(css.indexOf(":where(.fc-simulate)")).toBeLessThan(
      css.indexOf("@media (forced-colors: active)"),
    );
  });

  it("omits forced-colors simulation when forcedColorsSimulationClass is unset", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    expect(css).not.toMatch(/\.fc-simulate/);
  });

  it("rejects invalid simulation class names", () => {
    // Space, dot, starts with digit — all invalid CSS identifiers that
    // would break or widen the emitted selector.
    expect(() =>
      generateCSS(output, {
        ...DEFAULT_CONFIG.options,
        forcedColorsSimulationClass: "has space",
      }),
    ).toThrow(/forcedColorsSimulationClass/);
    expect(() =>
      generateCSS(output, {
        ...DEFAULT_CONFIG.options,
        highContrastSimulationClass: ".dot-prefix",
      }),
    ).toThrow(/highContrastSimulationClass/);
    expect(() =>
      generateCSS(output, {
        ...DEFAULT_CONFIG.options,
        forcedColorsSimulationClass: "1starts-with-digit",
      }),
    ).toThrow(/forcedColorsSimulationClass/);
  });

  // --- Distinction rule (§6 tier-1) ---

  it("flags same-polarity surfaces below APCA threshold as needing distinction", () => {
    const workspace = output.light.surfaces.find((s) => s.slug === "workspace");
    const card = output.light.surfaces.find((s) => s.slug === "card");
    expect(workspace!.needsDistinction).toBe(true);
    expect(card!.needsDistinction).toBe(true);
  });

  it("atmosphere does NOT rescue distinction (chroma tapers at extremes, §5)", () => {
    const action = output.light.surfaces.find((s) => s.slug === "action");
    // action has targetChroma: 0.12 at position 2 (L=0.90). The safe
    // bicone taper reduces effective chroma to ~0.024 at that lightness,
    // so it can't carry the distinction. The rule flags action just
    // like card — atmosphere is a secondary signal, not a lightness
    // substitute.
    expect(action!.chroma).toBeGreaterThan(0);
    expect(action!.needsDistinction).toBe(true);
  });

  it("outermost surface (position 0) never carries distinction", () => {
    const page = output.light.surfaces.find((s) => s.slug === "page");
    const spotlight = output.light.surfaces.find((s) => s.slug === "spotlight");
    expect(page!.needsDistinction).toBeUndefined();
    expect(spotlight!.needsDistinction).toBeUndefined();
  });

  it("emits the distinction declaration on flagged surfaces", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    // Every non-outermost same-polarity surface needs distinction now.
    expect(css).toMatch(
      /\.surface-workspace \{[\s\S]*?box-shadow: inset 0 0 0 1px var\(--axm-border-decorative, currentColor\);/,
    );
    expect(css).toMatch(
      /\.surface-card \{[\s\S]*?box-shadow: inset 0 0 0 1px var\(--axm-border-decorative, currentColor\);/,
    );
    expect(css).toMatch(
      /\.surface-action \{[\s\S]*?box-shadow: inset 0 0 0 1px var\(--axm-border-decorative, currentColor\);/,
    );
    // Page rule should NOT have a box-shadow distinction line.
    const pageBlock = css.match(/\.surface-page \{[^}]+\}/)?.[0];
    expect(pageBlock).toBeDefined();
    expect(pageBlock).not.toMatch(/box-shadow:/);
  });

  it("respects per-surface overrides: false disables a would-be distinction", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      distinction: { overrides: { workspace: false } },
    });
    const workspaceBlock = css.match(/\.surface-workspace \{[^}]+\}/)?.[0];
    expect(workspaceBlock).toBeDefined();
    expect(workspaceBlock).not.toMatch(/box-shadow:/);
    // card still gets one
    expect(css).toMatch(/\.surface-card \{[\s\S]*?box-shadow: inset 0 0 0 1px/);
  });

  it("respects per-surface overrides: string emits literal CSS", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      distinction: { overrides: { card: "outline: 2px dashed red" } },
    });
    expect(css).toMatch(/\.surface-card \{[\s\S]*?outline: 2px dashed red;/);
  });

  it("mechanism: border emits a real border instead of inset shadow", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      distinction: { mechanism: "border" },
    });
    expect(css).toMatch(
      /\.surface-workspace \{[\s\S]*?border: 1px solid var\(--axm-border-decorative, currentColor\);/,
    );
    expect(css).not.toMatch(/box-shadow: inset 0 0 0 1px/);
  });

  it("mechanism: none skips all distinction emission", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      distinction: { mechanism: "none" },
    });
    expect(css).not.toMatch(/box-shadow: inset 0 0 0 1px var\(--axm-border-/);
  });
  it("mechanism: none still sets needsDistinction flags on solver output", () => {
    // Diagnostics survive even when emission is disabled so CLI validate
    // and downstream tooling can report where distinction would be needed.
    const out = solve({ ...DEFAULT_CONFIG, distinction: { mechanism: "none" } });
    const workspace = out.light.surfaces.find((s) => s.slug === "workspace");
    expect(workspace!.needsDistinction).toBe(true);
  });

  it("threshold override: Infinity makes every non-outermost surface distinct", () => {
    const cfg = {
      ...DEFAULT_CONFIG,
      distinction: { threshold: Number.POSITIVE_INFINITY },
    };
    const out = solve(cfg);
    for (const s of out.light.surfaces) {
      // page and spotlight are outermost in their polarities; they
      // stay undistinguished regardless of threshold.
      const outermost = s.slug === "page" || s.slug === "spotlight";
      if (outermost) {
        expect(s.needsDistinction).toBeUndefined();
      } else {
        expect(s.needsDistinction).toBe(true);
      }
    }
  });

  it("threshold override: 0 disables all distinction", () => {
    const cfg = { ...DEFAULT_CONFIG, distinction: { threshold: 0 } };
    const out = solve(cfg);
    for (const s of out.light.surfaces) {
      expect(s.needsDistinction).toBeUndefined();
    }
  });

  // --- Algebraic cross-regime state channels & semantic diff tokens ---

  it("emits solved algebraic state and semantic diff tokens on every surface", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      ...(DEFAULT_CONFIG.keyColors ? { keyColors: DEFAULT_CONFIG.keyColors } : {}),
      layer: true,
    });
    const pageBlock = css.match(/\.surface-page \{[^}]+\}/)?.[0];
    expect(pageBlock).toBeDefined();
    for (const token of [
      "--axm-focus:",
      "--axm-arrival:",
      "--axm-selection-surface:",
      "--axm-selection-text:",
      "--axm-selection-border:",
      "--axm-positive:",
      "--axm-negative:",
      "--axm-warning:",
      "--axm-invalid:",
    ]) {
      expect(pageBlock).toContain(token);
    }

    // All 8 algebraic state channels emitted in @layer axm.states with :where()
    const statesLayer = css.match(/@layer axm\.states \{[\s\S]*?\n\}/)?.[0];
    expect(statesLayer).toBeDefined();
    for (const cls of [
      ".state-focus:where(",
      ".state-arrival:where(",
      ".state-selected:where(",
      ".state-active:where(",
      ".state-current:where(",
      ".state-invalid:where(",
      ".state-disabled:where(",
      ".state-status {",
    ]) {
      expect(statesLayer).toContain(cls);
    }

    // Semantic text utilities emitted in @layer axm.utilities
    expect(css).toContain(".text-positive { color: var(--axm-positive, var(--axm-text-strong)); }");
    expect(css).toContain(".text-negative { color: var(--axm-negative, var(--axm-text-strong)); }");
    expect(css).toContain(".text-warning { color: var(--axm-warning, var(--axm-text-strong)); }");
  });

  it("guarantees >= Lc 75 APCA contrast for semantic tokens and selection tint across all default surfaces", () => {
    const keyCoords = {
      accent: { hue: 221.7231, chroma: 0.1109 },
      success: { hue: 149.5793, chroma: 0.192 },
      warning: { hue: 86.0468, chroma: 0.1617 },
      error: { hue: 25.3313, chroma: 0.2078 },
    };

    for (const mode of ["light", "dark"] as const) {
      for (const surface of output[mode].surfaces) {
        const keyL = surface.borderValues!.critical;
        const keyTaper = 1 - Math.abs(2 * keyL - 1);
        for (const [name, coord] of Object.entries(keyCoords)) {
          const lc = contrastWithChroma(
            keyL,
            coord.chroma * keyTaper,
            coord.hue,
            surface.lightness,
            0,
            0,
          );
          expect(lc, `${mode} ${surface.slug} ${name}`).toBeGreaterThanOrEqual(75);
        }

        const selL =
          surface.lightness > 0.5
            ? Math.max(Math.min(surface.lightness, 0.84), surface.lightness - 0.03)
            : Math.min(Math.max(surface.lightness, 0.32), surface.lightness + 0.04);
        const selTaper = 1 - Math.abs(2 * selL - 1);
        const selLc = contrastWithChroma(
          surface.textValues.high,
          0,
          0,
          selL,
          keyCoords.accent.chroma * selTaper,
          keyCoords.accent.hue,
        );
        expect(selLc, `${mode} ${surface.slug} selection text`).toBeGreaterThanOrEqual(75);
      }
    }
  });

  it("keeps compound Focus + Selection and Invalid distinct under real Forced Colors and .fc-simulate", () => {
    const css = generateCSS(output, {
      ...DEFAULT_CONFIG.options,
      forcedColorsSimulationClass: "fc-simulate",
    });
    const fcBlock = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(fcBlock).toContain("--axm-focus: Highlight;");
    expect(fcBlock).toContain("--axm-selection-surface: Highlight;");
    expect(fcBlock).toContain("--axm-selection-text: HighlightText;");
    expect(fcBlock).toContain("@supports (color: SelectedItem) and (color: SelectedItemText)");
    expect(fcBlock).toContain("--axm-selection-surface: SelectedItem;");
    expect(fcBlock).toContain("--axm-selection-text: SelectedItemText;");
    expect(fcBlock).toContain("--axm-positive: CanvasText;");
    expect(fcBlock).toContain("--axm-negative: CanvasText;");
    expect(fcBlock).toContain("outline: 2px solid CanvasText;");
    expect(fcBlock).toContain("border: 2px dashed CanvasText;");

    // State-owned 2px selected/active border is emitted AFTER inverted surface
    // distinction fallbacks (such as .surface-spotlight-action) so it is preserved.
    const fcSpotlightActionIdx = fcBlock.indexOf(".surface-spotlight-action {");
    const fcSelectedBorderIdx = fcBlock.indexOf("border: 2px solid var(--axm-selection-border);");
    expect(fcSpotlightActionIdx).toBeGreaterThan(-1);
    expect(fcSelectedBorderIdx).toBeGreaterThan(fcSpotlightActionIdx);

    // Non-fill state channels (.state-current, .state-invalid) never reset color,
    // preserving --axm-selection-text when composed with .state-selected / .state-active.
    const currentRule = css.match(/\.state-current:where\([^{]+\{[^}]+\}/)?.[0];
    const invalidRule = css.match(/\.state-invalid:where\([^{]+\{[^}]+\}/)?.[0];
    expect(currentRule).toBeDefined();
    expect(invalidRule).toBeDefined();
    expect(currentRule).not.toMatch(/\bcolor:/);
    expect(invalidRule).not.toMatch(/\bcolor:/);

    // Same compound protection, same-element selectors, and Shadow-DOM :host-context()
    // rules in .fc-simulate.
    const fcSim = css.slice(
      css.indexOf("/* Forced colors simulation"),
      css.indexOf("@media (forced-colors: active)"),
    );
    expect(fcSim).toContain("border: 2px solid var(--axm-selection-border);");
    expect(fcSim).toContain(".state-selected:where(.fc-simulate):where(");
    expect(fcSim).toContain(".state-invalid:where(.fc-simulate):where(");
    expect(fcSim).toContain(":host-context(.fc-simulate) .state-selected:where(");
    expect(fcSim).toContain(":host-context(.fc-simulate) .state-invalid:where(");
    expect(fcSim).toContain("outline: 2px solid CanvasText;");
    expect(fcSim).toContain("border: 2px dashed CanvasText;");
    expect(fcSim).toContain("--axm-selection-surface: SelectedItem;");
  });

  it("solves semantic foreground tokens independently of lowered or zero borderTargets.critical", () => {
    for (const critical of [30, 0]) {
      const lowBorderOutput = solve({
        ...DEFAULT_CONFIG,
        borderTargets: { decorative: 0, interactive: 0, critical },
      });
      const css = generateCSS(lowBorderOutput, {
        ...DEFAULT_CONFIG.options,
        keyColors: {
          ...DEFAULT_CONFIG.keyColors,
          success: "#777777",
        },
      });
      const pageBlock = css.match(/\.surface-page \{[^}]+\}/)?.[0];
      expect(pageBlock).toBeDefined();
      const positiveMatch = pageBlock!.match(
        /--axm-positive: light-dark\(oklch\((0\.\d+) .*?, oklch\((0\.\d+) /,
      );
      expect(positiveMatch).not.toBeNull();
      const lightL = Number(positiveMatch![1]);
      const darkL = Number(positiveMatch![2]);
      const lightPage = lowBorderOutput.light.surfaces.find((s) => s.slug === "page")!;
      const darkPage = lowBorderOutput.dark.surfaces.find((s) => s.slug === "page")!;
      // Achromatic semantic key color still achieves >= Lc 75 on both modes
      expect(contrastWithChroma(lightL, 0, 0, lightPage.lightness, 0, 0)).toBeGreaterThanOrEqual(
        75,
      );
      expect(contrastWithChroma(darkL, 0, 0, darkPage.lightness, 0, 0)).toBeGreaterThanOrEqual(75);
    }
  });

  it("CSS output matches golden master", () => {
    const css = generateCSS(output, DEFAULT_CONFIG.options);
    expect(css).toMatchSnapshot();
  });
});

describe("solver (rich config)", () => {
  const output = solve(RICH_CONFIG);

  it("places all 9 surfaces", () => {
    const slugs = output.light.surfaces.map((s) => s.slug);
    expect(slugs).toContain("page");
    expect(slugs).toContain("workspace");
    expect(slugs).toContain("card");
    expect(slugs).toContain("input");
    expect(slugs).toContain("action-soft");
    expect(slugs).toContain("success");
    expect(slugs).toContain("warning");
    expect(slugs).toContain("error");
    expect(slugs).toContain("spotlight");
    expect(slugs).toHaveLength(9);
  });

  it("status surfaces have distinct hue angles", () => {
    const success = output.light.surfaces.find((s) => s.slug === "success");
    const warning = output.light.surfaces.find((s) => s.slug === "warning");
    const error = output.light.surfaces.find((s) => s.slug === "error");

    // Each should have a resolved hue from its key color
    expect(success!.hue).toBeDefined();
    expect(warning!.hue).toBeDefined();
    expect(error!.hue).toBeDefined();

    // All three hues should be distinct
    const hues = new Set([success!.hue, warning!.hue, error!.hue]);
    expect(hues.size).toBe(3);
  });

  it("action-soft has brand hue with chroma", () => {
    const actionSoft = output.light.surfaces.find((s) => s.slug === "action-soft");
    expect(actionSoft!.hue).toBeDefined();
    expect(actionSoft!.chroma).toBe(0.08);
  });

  it("safety margin covers yellow hue (warning surface)", () => {
    // Yellow hues have stronger HK effects — verify margin is sufficient
    const warning = output.dark.surfaces.find((s) => s.slug === "warning");
    const taperFactor = 1 - Math.abs(2 * warning!.lightness - 1);
    const taperedChroma = (warning!.chroma ?? 0) * taperFactor;
    const hue = warning!.hue ?? 0;

    const achromatic = contrastForPair(warning!.textValues.subtlest, warning!.lightness);
    const chromatic = contrastWithChroma(
      warning!.textValues.subtlest,
      0,
      0,
      warning!.lightness,
      taperedChroma,
      hue,
    );

    // Safety margin for C=0.10 is 3.0 pts
    expect(Math.abs(achromatic - chromatic)).toBeLessThan(3.0);
  });

  it("HC block replicates inverted-polarity branch swap", () => {
    const css = generateCSS(output, RICH_CONFIG.options);
    // The spotlight surface is inverted. Its HC values under light-dark()
    // must be swapped so the first slot holds the dark L (since
    // color-scheme: dark is set on inverted surfaces).
    //
    // In RICH_CONFIG: inverted.highContrast.light[0] = 0.04 (dark L for
    // inverted in light mode), and inverted.highContrast.dark[0] = 0.96
    // (light L for inverted in dark mode). After branch swap, the CSS
    // should emit light-dark(0.96..., 0.04...) for --axm-surface.
    const hcBlock = css.match(/@media \(prefers-contrast[\s\S]*?\n\}/)?.[0];
    expect(hcBlock).toBeDefined();
    const spotlight = hcBlock!.match(/\.surface-spotlight \{[^}]+\}/)?.[0];
    expect(spotlight).toBeDefined();
    // First argument of light-dark() for --axm-surface should be the
    // DARK lightness (0.96, from the dark HC scale), not 0.04.
    expect(spotlight).toMatch(
      /--axm-surface: light-dark\(oklch\(0\.9600[\s\S]*?,[\s\S]*?oklch\(0\.0400/,
    );
  });

  it("alert role emits Canvas/CanvasText baseline and @supports Mark/MarkText enhancement", () => {
    const css = generateCSS(output, RICH_CONFIG.options);
    const forcedBlock = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(forcedBlock).toBeDefined();
    const supportsIdx = forcedBlock.indexOf("@supports (color: Mark) and (color: MarkText)");
    expect(supportsIdx).toBeGreaterThan(0);

    // Baseline rule before @supports uses Canvas background and CanvasText foreground
    const baselinePart = forcedBlock.slice(0, supportsIdx);
    const successBaseline = baselinePart.match(/\.surface-success \{[^}]+\}/)?.[0];
    expect(successBaseline).toBeDefined();
    expect(successBaseline).toContain("--axm-surface: Canvas;");
    expect(successBaseline).toContain("--axm-text-high: CanvasText;");
    // Never emit Mark as foreground on Canvas or duplicate custom-property declarations
    expect(successBaseline).not.toContain("--axm-text-high: Mark;");

    // @supports block pairs Mark background with MarkText foreground and borders
    const supportsPart = forcedBlock.slice(supportsIdx);
    const successMark = supportsPart.match(/\.surface-success \{[^}]+\}/)?.[0];
    expect(successMark).toBeDefined();
    expect(successMark).toContain("--axm-surface: Mark;");
    expect(successMark).toContain("--axm-text-high: MarkText;");
    expect(successMark).toContain("--axm-border-decorative: MarkText;");
  });

  it("fits all rich-config border values without undershoot or overshoot", () => {
    const targets = RICH_CONFIG.borderTargets!;
    for (const mode of ["light", "dark"] as const) {
      for (const surface of output[mode].surfaces) {
        assertSurfaceBordersFit(mode, surface, targets);
      }
    }
  });

  it("CSS output matches golden master for rich config", () => {
    const css = generateCSS(output, RICH_CONFIG.options);
    expect(css).toMatchSnapshot();
  });
});
