/**
 * Barrel export for the six interactive Light-DOM Lit instruments in
 * `@design-axioms/color-ui`.
 */
import { AxmPaletteGrid } from "./instruments/palette-grid.ts";
import { AxmPreferencesPreview } from "./instruments/preferences-preview.ts";
import { AxmSurfaceMap } from "./instruments/surface-map.ts";
import { AxmSurfaceTile } from "./instruments/surface-tile.ts";
import { AxmTaperCurve } from "./instruments/taper-curve.ts";
import { AxmValidityGrid } from "./instruments/validity-grid.ts";

export {
  AxmPaletteGrid,
  AxmPreferencesPreview,
  AxmSurfaceMap,
  AxmSurfaceTile,
  AxmTaperCurve,
  AxmValidityGrid,
};

export function defineColorInstruments(): void {
  if (typeof customElements === "undefined") return;
  const defs: ReadonlyArray<readonly [string, CustomElementConstructor]> = [
    ["axm-surface-tile", AxmSurfaceTile],
    ["axm-surface-map", AxmSurfaceMap],
    ["axm-taper-curve", AxmTaperCurve],
    ["axm-preferences-preview", AxmPreferencesPreview],
    ["axm-validity-grid", AxmValidityGrid],
    ["axm-palette-grid", AxmPaletteGrid],
  ];
  for (const [name, ctor] of defs) {
    if (!customElements.get(name)) customElements.define(name, ctor);
  }
}
