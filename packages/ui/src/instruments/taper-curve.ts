import { html, svg } from "lit";
import { parseKeyColor } from "@design-axioms/color/browser";
import { AxmColorInstrument, renderBrandStrip, surfaceMetaList } from "./base.ts";

/**
 * Interactive bicone chroma-taper visualizer.
 * Deliberately computes literal `oklch(l c h)` stops to plot the raw mathematical
 * taper `1 - |2L - 1|` across L = 0..1 against each solved surface's lightness.
 */
export class AxmTaperCurve extends AxmColorInstrument {
  override render() {
    const ctrl = this.getController();
    const st = ctrl.getState();
    const parsed = parseKeyColor(st.brandHex) ?? { hue: 288, chroma: 0.18 };
    const hue = parsed.hue;
    const maxChroma = parsed.chroma;

    const taper = (l: number) => 1 - Math.abs(2 * l - 1);
    const colorAt = (l: number) =>
      `oklch(${l.toFixed(3)} ${(maxChroma * taper(l)).toFixed(4)} ${hue})`;

    const stops: string[] = [];
    for (let i = 0; i <= 80; i++) {
      const l = i / 80;
      stops.push(`${colorAt(l)} ${(l * 100).toFixed(1)}%`);
    }
    const gradient = `linear-gradient(to right, ${stops.join(", ")})`;

    const surfaces = surfaceMetaList(ctrl)
      .map((s) => ({ name: s.label, l: s.solved.lightness }))
      .toSorted((a, b) => a.l - b.l);

    const connectorPath = (l: number, index: number): string => {
      const W = 400;
      const H = 30;
      const fromX = l * W;
      const toX = ((2 * index + 1) / (2 * surfaces.length)) * W;
      const r = 6;
      if (Math.abs(fromX - toX) < 2) {
        return `M${fromX},0 L${fromX},${H}`;
      }
      const dir = toX > fromX ? 1 : -1;
      const midY = H * 0.45;
      return [
        `M${fromX},0`,
        `L${fromX},${midY - r}`,
        `Q${fromX},${midY} ${fromX + dir * r},${midY}`,
        `L${toX - dir * r},${midY}`,
        `Q${toX},${midY} ${toX},${midY + r}`,
        `L${toX},${H}`,
      ].join(" ");
    };

    return html`
      <div class="axm-inst axm-taper-curve surface-page border-decorative">
        ${renderBrandStrip(ctrl, `${this.instanceId}-tc`)}
        <div class="axm-tc-strip-wrap">
          <div class="axm-tc-axis mono text-subtle">
            <span>Dark</span>
            <span>Light</span>
          </div>
          <div
            class="axm-tc-strip border-decorative"
            role="img"
            aria-label=${`Bicone chroma taper from L=0 to L=1 at hue ${Math.round(hue)} degrees`}
            style=${`background: ${gradient}`}
          >
            ${surfaces.map(
              (s) => html`
                <div class="axm-tc-marker" style=${`left: ${(s.l * 100).toFixed(1)}%`}>
                  <div class=${`axm-tc-tick ${s.l > 0.5 ? "tick-dark" : "tick-light"}`}></div>
                </div>
              `,
            )}
          </div>
        </div>
        <svg
          class="axm-tc-connectors text-subtlest"
          viewBox="0 0 400 30"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          ${surfaces.map(
            (s, i) => svg`<path d=${connectorPath(s.l, i)} class="axm-tc-connector" />`,
          )}
        </svg>
        <div class="axm-tc-surfaces">
          ${surfaces.map(
            (s) => html`
              <div class="axm-tc-item">
                <div class="axm-tc-pair">
                  <span
                    class="axm-tc-swatch border-decorative"
                    style=${`background: ${colorAt(s.l)}`}
                  ></span>
                  <span
                    class="axm-tc-swatch border-decorative"
                    style=${`background: oklch(${s.l.toFixed(3)} 0 0)`}
                  ></span>
                </div>
                <span class="axm-tc-name text-high">${s.name}</span>
                <span class="axm-tc-pct mono text-subtlest"
                  >${Math.round(taper(s.l) * 100)}% chroma</span
                >
              </div>
            `,
          )}
        </div>
      </div>
    `;
  }
}
