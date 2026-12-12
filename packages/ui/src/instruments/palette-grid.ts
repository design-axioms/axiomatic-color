import { html, nothing } from "lit";
import { DEFAULT_CONFIG, contrastForPair, parseKeyColor } from "@design-axioms/color/browser";
import type { ReactiveThemeController } from "../theme-controller.ts";
import { AxmColorInstrument, litApcaBadge } from "./base.ts";

interface PaletteRow {
  readonly name: string;
  readonly steps: ReadonlyArray<{ readonly l: number; readonly css: string }>;
}

/**
 * WCAG-clean interactive palette contrast explorer.
 * Deliberately renders raw `oklch()` scale swatches so readers can test arbitrary
 * background/foreground pairs against APCA contrast targets.
 */
export class AxmPaletteGrid extends AxmColorInstrument {
  #bg: { row: number; step: number } = { row: 0, step: 0 };
  #fg: { row: number; step: number } = { row: 0, step: 5 };
  #pickTarget: "bg" | "fg" = "bg";

  #buildRows(ctrl: ReactiveThemeController): PaletteRow[] {
    const config = ctrl.theme.getConfig();
    const dark = ctrl.isDark();
    const lightnesses = dark
      ? [...config.scale.page.dark, ...config.scale.inverted.dark]
      : [...config.scale.page.light, ...config.scale.inverted.light];

    const keyColors = { ...DEFAULT_CONFIG.keyColors, ...config.keyColors };
    const parse = (key: string) => {
      const hex = keyColors[key];
      return (hex ? parseKeyColor(hex) : null) ?? { hue: 0, chroma: 0 };
    };
    const makeSteps = (hue: number, chroma: number) =>
      lightnesses.map((l) => {
        const taper = 1 - Math.abs(2 * l - 1);
        return { l, css: `oklch(${l.toFixed(3)} ${(chroma * taper).toFixed(3)} ${hue})` };
      });

    const brand = parse("brand");
    const accent = parse("accent");
    const success = parse("success");
    const warning = parse("warning");
    const error = parse("error");

    return [
      { name: "Gray", steps: makeSteps(0, 0) },
      { name: "Brand", steps: makeSteps(brand.hue, brand.chroma) },
      { name: "Accent", steps: makeSteps(accent.hue, accent.chroma) },
      { name: "Success", steps: makeSteps(success.hue, success.chroma) },
      { name: "Warning", steps: makeSteps(warning.hue, warning.chroma) },
      { name: "Error", steps: makeSteps(error.hue, error.chroma) },
    ];
  }

  override render() {
    const ctrl = this.getController();
    const rows = this.#buildRows(ctrl);
    const maxStep = Math.max(0, (rows[0]?.steps.length ?? 1) - 1);
    const bgStep =
      rows[this.#bg.row]?.steps[Math.min(this.#bg.step, maxStep)] ?? rows[0]!.steps[0]!;
    const fgStep =
      rows[this.#fg.row]?.steps[Math.min(this.#fg.step, maxStep)] ?? rows[0]!.steps[maxStep]!;
    const bgName = `${rows[this.#bg.row]?.name ?? "Gray"} ${this.#bg.step + 1}`;
    const fgName = `${rows[this.#fg.row]?.name ?? "Gray"} ${this.#fg.step + 1}`;
    const lc = Math.round(contrastForPair(fgStep.l, bgStep.l));
    const status = lc >= 90 ? "met" : lc >= 75 ? "close" : "unmet";
    const verdict =
      lc >= 95
        ? "Body text contrast met (Lc >= 95)"
        : lc >= 75
          ? "Large text / subtle grade only (Lc 75-94)"
          : "Below legible text floor (Lc < 75)";

    return html`
      <div class="axm-inst axm-palette-grid surface-page border-decorative">
        <div class="axm-pg-toolbar surface-workspace border-decorative">
          <fieldset class="segmented radio-segmented">
            <legend class="sr-only">Picking role</legend>
            <label class="seg-radio">
              <input
                type="radio"
                name=${`${this.instanceId}-pg-role`}
                value="bg"
                .checked=${this.#pickTarget === "bg"}
                @change=${() => {
                  this.#pickTarget = "bg";
                  this.requestUpdate();
                }}
              />
              <span>Pick background (${bgName})</span>
            </label>
            <label class="seg-radio">
              <input
                type="radio"
                name=${`${this.instanceId}-pg-role`}
                value="fg"
                .checked=${this.#pickTarget === "fg"}
                @change=${() => {
                  this.#pickTarget = "fg";
                  this.requestUpdate();
                }}
              />
              <span>Pick text (${fgName})</span>
            </label>
          </fieldset>
        </div>

        <div class="axm-pg-grid" role="group" aria-label="Palette swatches">
          ${rows.map(
            (row, rowIdx) => html`
              <div class="axm-pg-row">
                <span class="axm-pg-row-label text-subtle">${row.name}</span>
                <div class="axm-pg-swatches">
                  ${row.steps.map((step, stepIdx) => {
                    const isBg = this.#bg.row === rowIdx && this.#bg.step === stepIdx;
                    const isFg = this.#fg.row === rowIdx && this.#fg.step === stepIdx;
                    const pairLc = Math.round(contrastForPair(step.l, bgStep.l));
                    const isValidFg = this.#pickTarget === "fg" && pairLc >= 75;
                    const active = this.#pickTarget === "bg" ? isBg : isFg;
                    return html`
                      <button
                        type="button"
                        class=${`axm-pg-swatch ${isBg ? "is-bg" : ""} ${isFg ? "is-fg" : ""} ${isValidFg ? "is-valid-fg" : ""}`}
                        aria-pressed=${String(active)}
                        aria-label=${`${row.name} step ${stepIdx + 1}, lightness ${Math.round(step.l * 100)}%, APCA Lc ${pairLc} against ${bgName}`}
                        @click=${() => {
                          if (this.#pickTarget === "bg") {
                            this.#bg = { row: rowIdx, step: stepIdx };
                          } else {
                            this.#fg = { row: rowIdx, step: stepIdx };
                          }
                          this.requestUpdate();
                        }}
                      >
                        <span
                          class="axm-pg-fill"
                          style=${`background: ${step.css}`}
                          aria-hidden="true"
                        ></span>
                        ${isBg
                          ? html`<span class="axm-pg-tag mono" aria-hidden="true">BG</span>`
                          : nothing}
                        ${isFg
                          ? html`<span class="axm-pg-tag mono" aria-hidden="true">FG</span>`
                          : nothing}
                        ${!isBg && !isFg && isValidFg
                          ? html`<span
                              class=${`axm-pg-valid-dot ${step.l > 0.55 ? "on-light" : "on-dark"}`}
                              aria-hidden="true"
                            ></span>`
                          : nothing}
                      </button>
                    `;
                  })}
                </div>
              </div>
            `,
          )}
        </div>

        <div
          class="axm-pg-verdict surface-workspace border-decorative"
          role="status"
          aria-live="polite"
        >
          <div
            class="axm-pg-sample border-decorative"
            style=${`background: ${bgStep.css}; color: ${fgStep.css}`}
          >
            <span class="axm-pg-sample-aa">Aa</span>
            <span>${fgName} on ${bgName}</span>
          </div>
          <div class="axm-pg-summary">
            ${litApcaBadge(lc, { target: 95, status })}
            <span class="text-strong axm-pg-verdict-copy">${verdict}</span>
          </div>
        </div>
      </div>
    `;
  }
}
