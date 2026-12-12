/**
 * Lazy Light-DOM Lit `<axm-theme-popover>` environment control.
 *
 * Mounts inside Typebook's `#theme-menu [data-environment-slot]` (or any host
 * container) on first `beforetoggle`, driving one singleton
 * `ReactiveThemeController` with Brand & Accent sliders, validated hex inputs
 * (inside `<details>` bodies, never nested in `<summary>`), preset swatches,
 * Contrast simulation radios, and an accessible `aria-disabled` Reset button.
 */
import { LitElement, html } from "lit";
import { DEFAULT_CONFIG, formatOklchHex, parseKeyColor } from "@design-axioms/color/browser";
import {
  DEFAULT_ACCENT,
  DEFAULT_BRAND,
  NEUTRAL_HEX,
  initReactiveThemeController,
  type AccessibilityRegime,
  type ReactiveThemeController,
  type ReactiveThemeControllerOptions,
} from "./theme-controller.ts";

interface PresetColor {
  readonly label: string;
  readonly hex: string;
}

const DEFAULT_KEYS = DEFAULT_CONFIG.keyColors ?? {};

const PRESETS: readonly PresetColor[] = [
  { label: "Neutral", hex: NEUTRAL_HEX },
  { label: "Violet", hex: DEFAULT_BRAND },
  { label: "Teal", hex: DEFAULT_ACCENT },
  { label: "Green", hex: DEFAULT_KEYS.success ?? "#22c55e" },
  { label: "Amber", hex: DEFAULT_KEYS.warning ?? "#eab308" },
  { label: "Red", hex: DEFAULT_KEYS.error ?? "#ef4444" },
];

const HUE_LANDMARKS: ReadonlyArray<readonly [string, string]> = [
  ["29", "Red"],
  ["86", "Amber"],
  ["142", "Green"],
  ["221", "Teal"],
  ["288", "Violet"],
];

const REGIMES: ReadonlyArray<readonly [AccessibilityRegime, string]> = [
  ["default", "Default"],
  ["hc", "High contrast"],
  ["forced", "Forced colors"],
];

type ChannelRole = "brand" | "accent";

interface ChannelLocalState {
  hue: number;
  chroma: number;
  editingHex: boolean;
  hexDraft: string;
  hexInvalid: boolean;
}

export class AxmThemePopover extends LitElement {
  controller?: ReactiveThemeController;
  controllerOptions?: ReactiveThemeControllerOptions;

  #unsubscribe: (() => void) | undefined;
  #resetStatus = "";
  #channels: Record<ChannelRole, ChannelLocalState> = {
    brand: {
      hue: 288,
      chroma: 0.18,
      editingHex: false,
      hexDraft: DEFAULT_BRAND,
      hexInvalid: false,
    },
    accent: {
      hue: 221,
      chroma: 0.11,
      editingHex: false,
      hexDraft: DEFAULT_ACCENT,
      hexInvalid: false,
    },
  };

  override createRenderRoot(): this {
    return this;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const ctrl = this.controller ?? initReactiveThemeController(this.controllerOptions);
    this.controller = ctrl;
    this.#syncChannelsFromController(ctrl);
    this.#unsubscribe?.();
    this.#unsubscribe = ctrl.subscribe(() => {
      this.#syncChannelsFromController(ctrl);
      this.requestUpdate();
    });
  }

  override disconnectedCallback(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    super.disconnectedCallback();
  }

  #syncChannelsFromController(ctrl: ReactiveThemeController): void {
    const st = ctrl.getState();
    for (const role of ["brand", "accent"] as const) {
      const hex = (role === "brand" ? st.brandHex : st.accentHex).toLowerCase();
      const parsed = parseKeyColor(hex) ?? { hue: 0, chroma: 0 };
      const local = this.#channels[role];
      if (parsed.chroma > 0.005) local.hue = parsed.hue;
      local.chroma = parsed.chroma;
      if (!local.editingHex) {
        local.hexDraft = hex;
        local.hexInvalid = false;
      }
    }
  }

  #onResetClick(): void {
    const ctrl = this.controller;
    if (!ctrl) return;
    if (!ctrl.isModified()) {
      this.#resetStatus = "Theme is already at defaults.";
      this.requestUpdate();
      return;
    }
    ctrl.resetAll();
    this.#resetStatus = "Theme reset to defaults.";
    this.requestUpdate();
  }

  #onHueInput(role: ChannelRole, event: Event): void {
    const ctrl = this.controller;
    if (!ctrl) return;
    const input = event.target as HTMLInputElement;
    const local = this.#channels[role];
    local.hue = Number(input.value);
    if (local.chroma < 0.01) local.chroma = 0.14;
    ctrl.setKeyColor(role, formatOklchHex(0.6, local.chroma, local.hue));
  }

  #onChromaInput(role: ChannelRole, event: Event): void {
    const ctrl = this.controller;
    if (!ctrl) return;
    const input = event.target as HTMLInputElement;
    const local = this.#channels[role];
    local.chroma = Number(input.value);
    const hex = local.chroma <= 0.002 ? NEUTRAL_HEX : formatOklchHex(0.6, local.chroma, local.hue);
    ctrl.setKeyColor(role, hex);
  }

  #onHexFocus(role: ChannelRole): void {
    this.#channels[role].editingHex = true;
  }

  #onHexInput(role: ChannelRole, event: Event): void {
    const ctrl = this.controller;
    if (!ctrl) return;
    const value = (event.target as HTMLInputElement).value.trim();
    const local = this.#channels[role];
    local.hexDraft = value;
    const parsed = parseKeyColor(value);
    if (parsed) {
      local.hexInvalid = false;
      const normalized =
        value.startsWith("#") && value.length === 7
          ? value.toLowerCase()
          : formatOklchHex(0.6, parsed.chroma, parsed.hue);
      ctrl.setKeyColor(role, normalized);
    } else {
      local.hexInvalid = true;
    }
    this.requestUpdate();
  }

  #onHexBlur(role: ChannelRole): void {
    const ctrl = this.controller;
    const local = this.#channels[role];
    local.editingHex = false;
    local.hexInvalid = false;
    if (ctrl) {
      const st = ctrl.getState();
      local.hexDraft = (role === "brand" ? st.brandHex : st.accentHex).toLowerCase();
    }
    this.requestUpdate();
  }

  #onPresetClick(role: ChannelRole, hex: string): void {
    const local = this.#channels[role];
    local.editingHex = false;
    local.hexInvalid = false;
    this.controller?.setKeyColor(role, hex);
  }

  #onRegimeChange(value: AccessibilityRegime, event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.checked) this.controller?.setRegime(value);
  }

  #renderChannel(role: ChannelRole) {
    const ctrl = this.controller;
    const st = ctrl?.getState();
    const title = role === "brand" ? "Brand" : "Accent";
    const hex =
      (role === "brand" ? st?.brandHex : st?.accentHex)?.toLowerCase() ??
      (role === "brand" ? DEFAULT_BRAND : DEFAULT_ACCENT);
    const local = this.#channels[role];
    const dotBg =
      local.chroma > 0.005 ? `oklch(0.6 ${local.chroma} ${local.hue})` : "oklch(0.55 0 0)";
    const sliderVars = `--hue: ${local.hue}; --chroma: ${local.chroma}`;
    const hueId = `site-${role}-hue`;
    const chromaId = `site-${role}-chroma`;
    const hexId = `site-${role}-hex-input`;

    return html`
      <details class="theme-channel border-decorative" ?open=${role === "brand"}>
        <summary class="theme-channel-summary">
          <span
            class="theme-channel-dot"
            id=${`site-${role}-dot`}
            aria-hidden="true"
            style=${`background: ${dotBg}`}
          ></span>
          <span>${title}</span>
          <span class="mono text-subtle theme-channel-hex" id=${`site-${role}-hex`}>${hex}</span>
        </summary>
        <div class="theme-channel-body">
          <div class="theme-slider-row">
            <label for=${hueId} class="theme-slider-caption text-subtle">Hue</label>
            <input
              id=${hueId}
              type="range"
              class="axm-color-slider"
              data-channel="hue"
              min="0"
              max="360"
              step="1"
              .value=${String(Math.round(local.hue))}
              list="site-hue-landmarks"
              aria-label=${`${title} hue`}
              autocomplete="off"
              style=${sliderVars}
              @input=${(e: Event) => this.#onHueInput(role, e)}
            />
            <span class="mono text-subtle theme-slider-val" id=${`site-${role}-hue-val`}>
              ${Math.round(local.hue)}&deg;
            </span>
          </div>
          <div class="theme-slider-row">
            <label for=${chromaId} class="theme-slider-caption text-subtle">Chroma</label>
            <input
              id=${chromaId}
              type="range"
              class="axm-color-slider"
              data-channel="chroma"
              min="0"
              max="0.3"
              step="0.005"
              .value=${local.chroma.toFixed(3)}
              aria-label=${`${title} chroma`}
              autocomplete="off"
              style=${sliderVars}
              @input=${(e: Event) => this.#onChromaInput(role, e)}
            />
            <span class="mono text-subtle theme-slider-val" id=${`site-${role}-chroma-val`}>
              ${local.chroma.toFixed(2)}
            </span>
          </div>
          <div class="theme-hex-row">
            <label for=${hexId} class="theme-slider-caption text-subtle">Hex</label>
            <input
              id=${hexId}
              type="text"
              class=${`theme-hex-input mono surface-workspace text-high ${local.hexInvalid ? "hue-error border-critical" : "border-interactive"}`}
              .value=${local.hexDraft}
              aria-invalid=${local.hexInvalid ? "true" : "false"}
              spellcheck="false"
              autocomplete="off"
              @focus=${() => this.#onHexFocus(role)}
              @input=${(e: Event) => this.#onHexInput(role, e)}
              @blur=${() => this.#onHexBlur(role)}
            />
          </div>
          <div class="theme-presets" role="group" aria-label=${`${title} presets`}>
            ${PRESETS.map(
              (preset) => html`
                <button
                  type="button"
                  class="theme-preset-btn surface-workspace text-high border-interactive"
                  data-theme-preset=${role}
                  data-preset-hex=${preset.hex}
                  aria-pressed=${String(preset.hex.toLowerCase() === hex)}
                  @click=${() => this.#onPresetClick(role, preset.hex)}
                >
                  <span
                    class="theme-preset-dot"
                    aria-hidden="true"
                    style=${`background: ${preset.hex}`}
                  ></span>
                  ${preset.label}
                </button>
              `,
            )}
          </div>
        </div>
      </details>
    `;
  }

  override render() {
    const ctrl = this.controller;
    const regime = ctrl?.getState().regime ?? "default";
    const modified = ctrl?.isModified() ?? false;

    return html`
      <div class="axm-env-controls" id="axm-environment-controls">
        <div class="theme-popover-head border-decorative">
          <h2 class="theme-popover-title" id="site-theme-title">Atmosphere &amp; contrast</h2>
          <button
            type="button"
            id="site-theme-reset"
            class="theme-reset-btn text-subtle"
            aria-disabled=${String(!modified)}
            @click=${() => this.#onResetClick()}
          >
            Reset
          </button>
        </div>
        <p id="site-theme-reset-status" class="sr-only" role="status" aria-live="polite">
          ${this.#resetStatus}
        </p>
        <datalist id="site-hue-landmarks">
          ${HUE_LANDMARKS.map(
            ([value, label]) => html`<option value=${value} label=${label}></option>`,
          )}
        </datalist>
        ${this.#renderChannel("brand")} ${this.#renderChannel("accent")}
        <div class="theme-modes">
          <div class="theme-mode-group">
            <span class="theme-mode-label text-subtle" aria-hidden="true">Contrast</span>
            <fieldset class="segmented radio-segmented">
              <legend class="sr-only">Contrast</legend>
              ${REGIMES.map(
                ([value, label]) => html`
                  <label class="seg-radio">
                    <input
                      type="radio"
                      name="site-regime"
                      value=${value}
                      .checked=${regime === value}
                      autocomplete="off"
                      @change=${(e: Event) => this.#onRegimeChange(value, e)}
                    />
                    <span>${label}</span>
                  </label>
                `,
              )}
            </fieldset>
          </div>
          <p class="theme-regime-note text-subtle">
            <strong>High contrast</strong> and <strong>Forced colors</strong> preview
            solver-generated <code>hc-simulate</code> and <code>fc-simulate</code> classes alongside
            OS media queries.
          </p>
        </div>
      </div>
    `;
  }
}

export function defineThemePopover(): void {
  if (typeof customElements !== "undefined" && !customElements.get("axm-theme-popover")) {
    customElements.define("axm-theme-popover", AxmThemePopover);
  }
}

export interface MountEnvironmentControlOptions extends ReactiveThemeControllerOptions {
  readonly controller?: ReactiveThemeController;
}

/**
 * Typebook `[data-environment-slot]` mount helper. Idempotent on the same slot.
 */
export function mountEnvironmentControl(
  slot: HTMLElement,
  options?: MountEnvironmentControlOptions,
): void {
  if (slot.dataset.axmEnvMounted === "true") return;
  slot.dataset.axmEnvMounted = "true";
  defineThemePopover();
  const el = document.createElement("axm-theme-popover") as AxmThemePopover;
  if (options?.controller) el.controller = options.controller;
  else if (options) el.controllerOptions = options;
  slot.replaceChildren(el);
}

export default mountEnvironmentControl;
