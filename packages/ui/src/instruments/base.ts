/**
 * Shared Light-DOM Lit base class and helpers for `@design-axioms/color-ui`
 * interactive Color instruments.
 *
 * Subscribes once to the document's singleton `ReactiveThemeController`, exposes
 * solved surface metadata in the active mode, and delegates token pill / APCA
 * badge markup to the single source of truth in `tokens.ts`.
 */
import { LitElement, html } from "lit";
import { unsafeHTML } from "lit/directives/unsafe-html.js";
import { formatOklchHex, parseKeyColor, type SolvedSurface } from "@design-axioms/color/browser";
import {
  NEUTRAL_HEX,
  initReactiveThemeController,
  type ReactiveThemeController,
} from "../theme-controller.ts";
import { renderApcaBadgeHtml, renderTokenPillHtml, type ApcaBadgeOptions } from "../tokens.ts";

export interface SurfaceMeta {
  readonly slug: string;
  readonly label: string;
  readonly polarity: "page" | "inverted";
  readonly solved: SolvedSurface;
}

let nextInstrumentInstance = 0;

export abstract class AxmColorInstrument extends LitElement {
  controller?: ReactiveThemeController;
  protected readonly instanceId = `axm-inst-${++nextInstrumentInstance}`;
  #unsubscribe: (() => void) | undefined;

  override createRenderRoot(): this {
    return this;
  }

  protected getController(): ReactiveThemeController {
    this.controller ??= initReactiveThemeController();
    return this.controller;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const ctrl = this.getController();
    this.#unsubscribe?.();
    this.#unsubscribe = ctrl.subscribe(() => {
      this.requestUpdate();
    });
  }

  override disconnectedCallback(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    super.disconnectedCallback();
  }
}

export function surfaceMetaList(ctrl: ReactiveThemeController): SurfaceMeta[] {
  const config = ctrl.theme.getConfig();
  const output = ctrl.getSolvedOutput();
  const modeSurfaces = ctrl.isDark() ? output.dark.surfaces : output.light.surfaces;
  const rows: SurfaceMeta[] = [];
  for (const polarity of ["page", "inverted"] as const) {
    const bucket = config.surfaces[polarity];
    if (!bucket) continue;
    for (const [slug, spec] of Object.entries(bucket)) {
      const label = typeof spec === "number" ? slug : (spec.label ?? slug);
      const solved = modeSurfaces.find((s) => s.slug === slug);
      if (solved) rows.push({ slug, label, polarity, solved });
    }
  }
  return rows;
}

/** Lit wrapper around the canonical static Light-DOM token pill HTML emitter. */
export function litTokenPill(name: string): unknown {
  return unsafeHTML(renderTokenPillHtml(name, name));
}

/** Lit wrapper around the canonical static Light-DOM APCA badge HTML emitter. */
export function litApcaBadge(value: number, options?: Omit<ApcaBadgeOptions, "href">): unknown {
  return unsafeHTML(renderApcaBadgeHtml(value, options));
}

/** Inline Hue / Chroma / Light-Dark control bar shared by SurfaceTile and TaperCurve. */
export function renderBrandStrip(ctrl: ReactiveThemeController, idPrefix: string) {
  const st = ctrl.getState();
  const parsed = parseKeyColor(st.brandHex) ?? { hue: 288, chroma: 0.18 };
  const hue = Math.round(parsed.hue);
  const chroma = parsed.chroma;
  const dark = ctrl.isDark();
  const sliderVars = `--hue: ${parsed.hue}; --chroma: ${chroma}`;

  const onHue = (e: Event) => {
    const nextHue = Number((e.target as HTMLInputElement).value);
    const nextChroma = chroma < 0.01 ? 0.14 : chroma;
    ctrl.setKeyColor("brand", formatOklchHex(0.6, nextChroma, nextHue));
  };
  const onChroma = (e: Event) => {
    const nextChroma = Number((e.target as HTMLInputElement).value);
    ctrl.setKeyColor(
      "brand",
      nextChroma <= 0.002 ? NEUTRAL_HEX : formatOklchHex(0.6, nextChroma, parsed.hue),
    );
  };

  return html`
    <div class="axm-inst-controls surface-workspace border-decorative">
      <div class="axm-inst-slider-pair">
        <label for=${`${idPrefix}-hue`} class="axm-inst-label text-subtle">Hue</label>
        <input
          id=${`${idPrefix}-hue`}
          type="range"
          class="axm-color-slider"
          data-channel="hue"
          min="0"
          max="360"
          step="1"
          .value=${String(hue)}
          aria-label="Brand hue"
          style=${sliderVars}
          @input=${onHue}
        />
        <span class="mono text-subtle axm-inst-val">${hue}&deg;</span>
      </div>
      <div class="axm-inst-slider-pair">
        <label for=${`${idPrefix}-chroma`} class="axm-inst-label text-subtle">Chroma</label>
        <input
          id=${`${idPrefix}-chroma`}
          type="range"
          class="axm-color-slider"
          data-channel="chroma"
          min="0"
          max="0.3"
          step="0.005"
          .value=${chroma.toFixed(3)}
          aria-label="Brand chroma"
          style=${sliderVars}
          @input=${onChroma}
        />
        <span class="mono text-subtle axm-inst-val">${chroma.toFixed(2)}</span>
      </div>
      <fieldset class="axm-inst-mode segmented radio-segmented">
        <legend class="sr-only">Color mode</legend>
        <label class="seg-radio">
          <input
            type="radio"
            name=${`${idPrefix}-mode`}
            value="light"
            .checked=${!dark}
            @change=${() => ctrl.setScheme("light")}
          />
          <span>Light</span>
        </label>
        <label class="seg-radio">
          <input
            type="radio"
            name=${`${idPrefix}-mode`}
            value="dark"
            .checked=${dark}
            @change=${() => ctrl.setScheme("dark")}
          />
          <span>Dark</span>
        </label>
      </fieldset>
    </div>
  `;
}
