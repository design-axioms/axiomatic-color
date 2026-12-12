import { html, nothing } from "lit";
import { AxmColorInstrument, renderBrandStrip, surfaceMetaList } from "./base.ts";

/** Interactive nested polarity composition with inline hue, chroma, and mode controls. */
export class AxmSurfaceTile extends AxmColorInstrument {
  override render() {
    const ctrl = this.getController();
    const hideControls = this.hasAttribute("hide-controls");
    const bySlug = new Map(surfaceMetaList(ctrl).map((s) => [s.slug, s.solved]));
    const fmt = (slug: string) => (bySlug.get(slug)?.lightness ?? 0).toFixed(3);

    return html`
      <div class="axm-inst axm-surface-tile hue-brand border-decorative">
        ${hideControls ? nothing : renderBrandStrip(ctrl, `${this.instanceId}-st`)}
        <div class="axm-st-comp surface-page">
          <div class="axm-st-row">
            <span class="axm-st-name text-high">Page</span>
            <span class="axm-st-l mono text-subtlest">L=${fmt("page")}</span>
          </div>
          <div class="axm-st-workspace surface-workspace">
            <div class="axm-st-row">
              <span class="axm-st-name text-high">Workspace</span>
              <span class="axm-st-l mono text-subtlest">L=${fmt("workspace")}</span>
            </div>
            <div class="axm-st-cards">
              <div class="axm-st-card surface-card border-decorative">
                <div class="axm-st-row">
                  <span class="axm-st-name text-high">Card</span>
                  <span class="axm-st-l mono text-subtlest">L=${fmt("card")}</span>
                </div>
                <p class="text-strong axm-st-copy">
                  Primary reading copy solved against the card surface.
                </p>
                <p class="text-subtle axm-st-meta">Secondary detail adapts automatically.</p>
                <button
                  type="button"
                  class="axm-st-btn surface-action hue-accent text-high border-interactive"
                >
                  Action
                </button>
              </div>
              <div class="axm-st-card surface-spotlight">
                <div class="axm-st-row">
                  <span class="axm-st-name text-high">Spotlight</span>
                  <span class="axm-st-l mono text-subtlest">L=${fmt("spotlight")}</span>
                </div>
                <p class="text-strong axm-st-copy">
                  Inverted polarity resets text and border contrast automatically.
                </p>
                <p class="text-subtle axm-st-meta">Guaranteed APCA gap against page polarity.</p>
                <button
                  type="button"
                  class="axm-st-btn surface-spotlight-action hue-accent text-high border-interactive"
                >
                  Spotlight action
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
