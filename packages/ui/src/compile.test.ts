import { describe, expect, it } from "vitest";
import { compileColorDocPage } from "./compile.ts";

describe("@design-axioms/color-ui/compile", () => {
  it("compiles static previews, LiveExample, and interactive tags while preserving code fences", () => {
    const md = [
      "# Surfaces",
      "",
      "<SurfaceMap />",
      "",
      "<BorderPreview />",
      "",
      "<GradePreview />",
      "",
      "<PipelineDiagram />",
      "",
      '<LiveExample surface="surface-page" :html=\'`<div class="surface-card">Hi</div>`\' :code=\'`<div class="surface-card">Hi</div>`\' />',
      "",
      '<SurfaceTile :show-controls="false" />',
      "<TaperCurve />",
      "<PreferencesPreview />",
      "<ValidityGrid />",
      "<PaletteGrid />",
      "",
      "```html",
      "<SurfaceMap />",
      "```",
    ].join("\n");

    const out = compileColorDocPage(md, { apcaReferenceHref: "/color/reference/apca/" });
    expect(out).toContain("<axm-surface-map></axm-surface-map>");
    expect(out).toContain("axm-border-preview");
    expect(out).toContain("axm-grade-preview");
    expect(out).toContain("axm-pipeline");
    expect(out).toContain("axm-live-example");
    expect(out).toContain('<details class="axm-le-details');
    expect(out).toContain('<axm-surface-tile hide-controls=""></axm-surface-tile>');
    expect(out).toContain("<axm-taper-curve></axm-taper-curve>");
    expect(out).toContain("<axm-preferences-preview></axm-preferences-preview>");
    expect(out).toContain("<axm-validity-grid></axm-validity-grid>");
    expect(out).toContain("<axm-palette-grid></axm-palette-grid>");
    expect(out).toContain("```html\n<SurfaceMap />\n```");
  });
});
