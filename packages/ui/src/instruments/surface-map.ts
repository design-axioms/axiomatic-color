import { html } from "lit";
import { AxmColorInstrument, litTokenPill, surfaceMetaList } from "./base.ts";

/** Live 7-surface polarity and lightness map for the Surfaces guide. */
export class AxmSurfaceMap extends AxmColorInstrument {
  override render() {
    const ctrl = this.getController();
    const bySlug = new Map(surfaceMetaList(ctrl).map((s) => [s.slug, s.solved]));
    const fmt = (slug: string) => (bySlug.get(slug)?.lightness ?? 0).toFixed(3);

    return html`
      <div class="axm-inst axm-surface-map hue-brand border-decorative">
        <div class="axm-sm-page surface-page">
          <div class="axm-sm-head">
            <div class="axm-sm-title">
              <span class="axm-sm-name text-high">Page</span>
              <span class="axm-sm-role text-subtlest">Base background</span>
              ${litTokenPill(".surface-page")}
            </div>
            <span class="axm-sm-l mono text-subtlest">L=${fmt("page")}</span>
          </div>
          <div class="axm-sm-workspace surface-workspace">
            <div class="axm-sm-head">
              <div class="axm-sm-title">
                <span class="axm-sm-name text-high">Workspace</span>
                <span class="axm-sm-role text-subtlest">Elevated work area</span>
                ${litTokenPill(".surface-workspace")}
              </div>
              <span class="axm-sm-l mono text-subtlest">L=${fmt("workspace")}</span>
            </div>
            <div class="axm-sm-cards">
              <div class="axm-sm-card surface-card">
                <div class="axm-sm-title">
                  <span class="axm-sm-name text-high">Card</span>
                  <span class="axm-sm-role text-subtlest">Content container</span>
                  ${litTokenPill(".surface-card")}
                </div>
                <span class="axm-sm-l mono text-subtlest">L=${fmt("card")}</span>
              </div>
              <div class="axm-sm-card surface-action hue-accent">
                <div class="axm-sm-title">
                  <span class="axm-sm-name text-high">Action</span>
                  <span class="axm-sm-role text-subtlest">Interactive element</span>
                  ${litTokenPill(".surface-action")}
                </div>
                <span class="axm-sm-l mono text-subtlest">L=${fmt("action")}</span>
              </div>
            </div>
            <div class="axm-sm-spotlight surface-spotlight">
              <div class="axm-sm-head">
                <div class="axm-sm-title">
                  <span class="axm-sm-name text-high">Spotlight</span>
                  <span class="axm-sm-role text-subtlest"
                    >Inverted &middot; High-emphasis callout</span
                  >
                  ${litTokenPill(".surface-spotlight")}
                </div>
                <span class="axm-sm-l mono text-subtlest">L=${fmt("spotlight")}</span>
              </div>
              <div class="axm-sm-cards">
                <div class="axm-sm-card surface-spotlight-card">
                  <div class="axm-sm-title">
                    <span class="axm-sm-name text-high">Spotlight Card</span>
                    <span class="axm-sm-role text-subtlest">Content container</span>
                    ${litTokenPill(".surface-spotlight-card")}
                  </div>
                  <span class="axm-sm-l mono text-subtlest">L=${fmt("spotlight-card")}</span>
                </div>
                <div class="axm-sm-card surface-spotlight-action hue-accent">
                  <div class="axm-sm-title">
                    <span class="axm-sm-name text-high">Spotlight Action</span>
                    <span class="axm-sm-role text-subtlest">Interactive element</span>
                    ${litTokenPill(".surface-spotlight-action")}
                  </div>
                  <span class="axm-sm-l mono text-subtlest">L=${fmt("spotlight-action")}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
}
