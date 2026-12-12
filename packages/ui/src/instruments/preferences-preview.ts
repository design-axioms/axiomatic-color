import { html } from "lit";
import type { AccessibilityRegime } from "../theme-controller.ts";
import { AxmColorInstrument, litTokenPill } from "./base.ts";

/** Interactive Default / High contrast / Forced colors regime preview. */
export class AxmPreferencesPreview extends AxmColorInstrument {
  #localRegime: AccessibilityRegime = "default";

  override render() {
    const regimes: ReadonlyArray<readonly [AccessibilityRegime, string, string]> = [
      ["default", "Default", "No user preferences set"],
      ["hc", "High contrast", "@media (prefers-contrast: more)"],
      ["forced", "Forced colors", "@media (forced-colors: active)"],
    ];
    const simClass =
      this.#localRegime === "hc"
        ? "hc-simulate"
        : this.#localRegime === "forced"
          ? "fc-simulate"
          : "";

    return html`
      <div class=${`axm-inst axm-preferences-preview hue-brand border-decorative ${simClass}`}>
        <div class="axm-pp-toolbar surface-workspace border-decorative">
          <fieldset class="segmented radio-segmented">
            <legend class="sr-only">Accessibility regime</legend>
            ${regimes.map(
              ([id, label, hint]) => html`
                <label class="seg-radio" title=${hint}>
                  <input
                    type="radio"
                    name=${`${this.instanceId}-pp-regime`}
                    value=${id}
                    .checked=${this.#localRegime === id}
                    @change=${() => {
                      this.#localRegime = id;
                      this.requestUpdate();
                    }}
                  />
                  <span>${label}</span>
                </label>
              `,
            )}
          </fieldset>
        </div>
        <div class="axm-pp-body surface-page">
          <div class="axm-pp-card surface-card border-decorative">
            <p class="text-high axm-pp-title">Account Settings</p>
            <p class="text-strong axm-pp-copy">Manage your profile and notification preferences.</p>
            <p class="text-subtle axm-pp-copy">Last updated 3 days ago.</p>
            <span class="text-subtlest axm-pp-meta">v2.4.1</span>
            <div class="axm-pp-actions">
              <button type="button" class="axm-pp-btn surface-action border-interactive text-high">
                Save
              </button>
              <button type="button" class="axm-pp-btn surface-card border-interactive text-high">
                Cancel
              </button>
            </div>
            <p class="text-subtle axm-pp-note">
              Same markup. The system re-solves contrast and borders for the selected regime.
            </p>
          </div>
        </div>
        <div class="axm-pp-legend surface-workspace border-decorative">
          ${litTokenPill(".text-high")} ${litTokenPill(".text-strong")}
          ${litTokenPill(".text-subtle")} ${litTokenPill(".text-subtlest")}
          ${litTokenPill(".border-interactive")} ${litTokenPill(".surface-action")}
        </div>
      </div>
    `;
  }
}
