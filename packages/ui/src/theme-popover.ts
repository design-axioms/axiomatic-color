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

interface HueLandmark {
  readonly hue: number;
  readonly chroma: number;
  readonly label: string;
}

const HUE_LANDMARKS: readonly HueLandmark[] = [
  { hue: 29, chroma: 0.21, label: "Red" },
  { hue: 86, chroma: 0.17, label: "Amber" },
  { hue: 142, chroma: 0.18, label: "Green" },
  { hue: 221, chroma: 0.11, label: "Teal" },
  { hue: 288, chroma: 0.18, label: "Violet" },
];

const CHROMA_MAX = 0.3;

const REGIMES: ReadonlyArray<readonly [AccessibilityRegime, string]> = [
  ["default", "Default"],
  ["hc", "High contrast"],
  ["forced", "Forced colors"],
];

type ChannelRole = "brand" | "accent";

interface ChannelLocalState {
  hue: number;
  chroma: number;
  anchorChroma: number;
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
      anchorChroma: 0.18,
      editingHex: false,
      hexDraft: DEFAULT_BRAND,
      hexInvalid: false,
    },
    accent: {
      hue: 221,
      chroma: 0.11,
      anchorChroma: 0.11,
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
    const brandParsed = parseKeyColor(DEFAULT_BRAND);
    const accentParsed = parseKeyColor(DEFAULT_ACCENT);
    if (brandParsed) this.#channels.brand.anchorChroma = brandParsed.chroma;
    if (accentParsed) this.#channels.accent.anchorChroma = accentParsed.chroma;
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
      local.anchorChroma = parsed.chroma;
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
    if (!local.hexInvalid && ctrl) {
      const st = ctrl.getState();
      local.hexDraft = (role === "brand" ? st.brandHex : st.accentHex).toLowerCase();
    }
    this.requestUpdate();
  }

  #onPresetClick(role: ChannelRole, hex: string): void {
    const local = this.#channels[role];
    local.editingHex = false;
    local.hexInvalid = false;
    const parsed = parseKeyColor(hex);
    if (parsed) local.anchorChroma = parsed.chroma;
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
    const hexErrorId = `site-${role}-hex-error`;

    return html`
      <details
        class="theme-channel border-decorative"
        name="axm-theme-channels"
        ?open=${role === "brand"}
      >
        <summary class="theme-channel-summary">
          <span
            class="theme-channel-dot"
            id=${`site-${role}-dot`}
            aria-hidden="true"
            style=${`background: ${dotBg}`}
          ></span>
          <span class="theme-channel-name">${title}</span>
          <span
            class="mono text-subtle theme-channel-hex"
            id=${`site-${role}-hex`}
            aria-hidden="true"
            >${hex}</span
          >
          <span class="theme-channel-chevron text-subtle" aria-hidden="true"></span>
        </summary>
        <div class="theme-channel-body">
          <div class="theme-slider-row">
            <label for=${hueId} class="theme-slider-caption text-subtle">Hue</label>
            <span class="theme-slider-wrap">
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
              ${HUE_LANDMARKS.filter((item) => Math.abs(item.hue - local.hue) > 10).map(
                (item) => html`
                  <span
                    class="theme-slider-landmark"
                    aria-hidden="true"
                    style=${`inset-inline-start: calc(0.5rem + ${item.hue / 360} * (100% - 1rem)); background: oklch(0.6 ${item.chroma} ${item.hue})`}
                  ></span>
                `,
              )}
            </span>
            <span class="mono text-subtle theme-slider-val" id=${`site-${role}-hue-val`}>
              ${Math.round(local.hue)}&deg;
            </span>
          </div>
          <div class="theme-slider-row">
            <label for=${chromaId} class="theme-slider-caption text-subtle">Chroma</label>
            <span class="theme-slider-wrap">
              <input
                id=${chromaId}
                type="range"
                class="axm-color-slider"
                data-channel="chroma"
                min="0"
                max=${String(CHROMA_MAX)}
                step="0.005"
                .value=${local.chroma.toFixed(3)}
                aria-label=${`${title} chroma`}
                autocomplete="off"
                style=${sliderVars}
                @input=${(e: Event) => this.#onChromaInput(role, e)}
              />
              ${local.anchorChroma > 0 &&
              local.anchorChroma < CHROMA_MAX &&
              Math.abs(local.anchorChroma - local.chroma) > 0.015
                ? html`
                    <span
                      class="theme-slider-landmark"
                      aria-hidden="true"
                      style=${`inset-inline-start: calc(0.5rem + ${local.anchorChroma / CHROMA_MAX} * (100% - 1rem)); background: oklch(0.6 ${local.anchorChroma} ${local.hue})`}
                    ></span>
                  `
                : null}
            </span>
            <span class="mono text-subtle theme-slider-val" id=${`site-${role}-chroma-val`}>
              ${local.chroma.toFixed(2)}
            </span>
          </div>
          <div class="theme-swatch-row">
            <div class="theme-presets" role="group" aria-label=${`${title} presets`}>
              ${PRESETS.map(
                (preset) => html`
                  <button
                    type="button"
                    class="theme-preset-btn"
                    data-theme-preset=${role}
                    data-preset-hex=${preset.hex}
                    aria-label=${preset.label}
                    title=${preset.label}
                    aria-pressed=${String(preset.hex.toLowerCase() === hex)}
                    @click=${() => this.#onPresetClick(role, preset.hex)}
                  >
                    <span
                      class="theme-preset-dot"
                      aria-hidden="true"
                      style=${`background: ${preset.hex}`}
                    ></span>
                  </button>
                `,
              )}
            </div>
            <label class="sr-only" for=${hexId}>${title} hex</label>
            <input
              id=${hexId}
              type="text"
              class=${`theme-hex-input mono surface-workspace text-high ${local.hexInvalid ? "hue-error border-critical" : "border-interactive"}`}
              .value=${local.hexDraft}
              aria-label=${`${title} hex`}
              aria-invalid=${local.hexInvalid ? "true" : "false"}
              aria-describedby=${local.hexInvalid ? hexErrorId : ""}
              spellcheck="false"
              autocomplete="off"
              @focus=${() => this.#onHexFocus(role)}
              @input=${(e: Event) => this.#onHexInput(role, e)}
              @blur=${() => this.#onHexBlur(role)}
            />
          </div>
          ${local.hexInvalid
            ? html`<p id=${hexErrorId} class="theme-hex-error hue-error text-strong" role="alert">
                Enter a valid hex color such as #22c55e.
              </p>`
            : null}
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
        <p id="site-theme-reset-status" class="sr-only" role="status">${this.#resetStatus}</p>
        <datalist id="site-hue-landmarks">
          ${HUE_LANDMARKS.map(
            (item) => html`<option value=${String(item.hue)} label=${item.label}></option>`,
          )}
        </datalist>
        ${this.#renderChannel("brand")} ${this.#renderChannel("accent")}
        <div class="theme-modes">
          <div class="theme-modes-head">
            <span class="theme-mode-label text-subtle" aria-hidden="true">Contrast</span>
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
          <fieldset class="theme-regime-choices">
            <legend class="sr-only">Contrast</legend>
            ${REGIMES.map(
              ([value, label]) => html`
                <label class="theme-regime-choice">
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
