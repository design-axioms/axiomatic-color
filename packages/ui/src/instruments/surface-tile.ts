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
          <div class="axm-st-text-row">
            <span class="text-high">High</span>
            <span class="text-strong">Strong</span>
            <span class="text-subtle">Subtle</span>
            <span class="text-subtlest">Subtlest</span>
          </div>
          <div class="axm-st-workspace surface-workspace">
            <div class="axm-st-row">
              <span class="axm-st-name text-high">Workspace</span>
              <span class="axm-st-l mono text-subtlest">L=${fmt("workspace")}</span>
            </div>
            <div class="axm-st-text-row">
              <span class="text-high">High</span>
              <span class="text-strong">Strong</span>
              <span class="text-subtle">Subtle</span>
              <span class="text-subtlest">Subtlest</span>
            </div>
            <div class="axm-st-cards">
              <div class="axm-st-card surface-card">
                <div class="axm-st-row">
                  <span class="axm-st-name text-high">Card</span>
                  <span class="axm-st-l mono text-subtlest">L=${fmt("card")}</span>
                </div>
                <div class="axm-st-text-col">
                  <span class="text-strong">Body text on card</span>
                  <span class="text-subtle">Secondary info</span>
                  <span class="text-subtlest">Metadata</span>
                </div>
                <div class="axm-st-border-row" aria-hidden="true">
                  <span class="axm-st-border border-decorative"></span>
                  <span class="axm-st-border border-interactive"></span>
                  <span class="axm-st-border border-critical"></span>
                </div>
              </div>
              <div class="axm-st-card surface-action hue-accent">
                <div class="axm-st-row">
                  <span class="axm-st-name text-high">Action</span>
                  <span class="axm-st-l mono text-subtlest">L=${fmt("action")}</span>
                </div>
                <div class="axm-st-text-col">
                  <span class="text-strong">Button label</span>
                  <span class="text-subtlest">Hint text</span>
                </div>
              </div>
            </div>
            <div class="axm-st-spotlight surface-spotlight">
              <div class="axm-st-row">
                <span class="axm-st-name text-high">Spotlight</span>
                <span class="axm-st-l mono text-subtlest"
                  >inverted &middot; L=${fmt("spotlight")}</span
                >
              </div>
              <div class="axm-st-text-row">
                <span class="text-high">High</span>
                <span class="text-strong">Strong</span>
                <span class="text-subtle">Subtle</span>
                <span class="text-subtlest">Subtlest</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
