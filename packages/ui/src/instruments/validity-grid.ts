import { html } from "lit";
import { DEFAULT_CONFIG, TEXT_GRADES, contrastForPair } from "@design-axioms/color/browser";
import { AxmColorInstrument, litApcaBadge, litTokenPill, surfaceMetaList } from "./base.ts";

const VG_TEXT_TOKENS = [
  { key: "high", label: ".text-high", cls: "text-high" },
  { key: "strong", label: ".text-strong", cls: "text-strong" },
  { key: "subtle", label: ".text-subtle", cls: "text-subtle" },
  { key: "subtlest", label: ".text-subtlest", cls: "text-subtlest" },
] as const;

const VG_BORDER_TOKENS = [
  { key: "decorative", label: ".border-decorative", cls: "border-decorative" },
  { key: "interactive", label: ".border-interactive", cls: "border-interactive" },
  { key: "critical", label: ".border-critical", cls: "border-critical" },
] as const;

/** WCAG-clean Surface × Token APCA contrast matrix with semantic headers and button cells. */
export class AxmValidityGrid extends AxmColorInstrument {
  #atmosphere: "none" | "brand" | "accent" = "none";
  #selectedKey: { readonly surface: string; readonly token: string } | null = null;

  override render() {
    const ctrl = this.getController();
    const config = ctrl.theme.getConfig();
    const borderTargets = config.borderTargets ?? DEFAULT_CONFIG.borderTargets!;
    const surfaces = surfaceMetaList(ctrl);
    const hueClass =
      this.#atmosphere === "brand"
        ? "hue-brand"
        : this.#atmosphere === "accent"
          ? "hue-accent"
          : "";

    const statusFor = (achieved: number, target: number): "met" | "close" | "unmet" =>
      achieved >= target ? "met" : achieved >= target - 5 ? "close" : "unmet";

    const computedRows = surfaces.map((row) => {
      const surfaceClass = `surface-${row.slug}`;
      const cells = [
        ...VG_TEXT_TOKENS.map((tok) => {
          const achieved = Math.round(
            contrastForPair(row.solved.textValues[tok.key], row.solved.lightness),
          );
          const target = TEXT_GRADES[tok.key];
          return {
            type: "text" as const,
            key: tok.key,
            cls: tok.cls,
            achieved,
            target,
            status: statusFor(achieved, target),
          };
        }),
        ...VG_BORDER_TOKENS.map((tok) => {
          const fg = row.solved.borderValues?.[tok.key] ?? row.solved.lightness;
          const achieved = Math.round(contrastForPair(fg, row.solved.lightness));
          const target = borderTargets[tok.key];
          return {
            type: "border" as const,
            key: tok.key,
            cls: tok.cls,
            achieved,
            target,
            status: statusFor(achieved, target),
          };
        }),
      ];
      return { row, surfaceClass, cells };
    });

    // Recompute selected cell detail live from the current mode and key colors.
    const liveSelected = this.#selectedKey
      ? (computedRows
          .filter((r) => r.row.slug === this.#selectedKey!.surface)
          .flatMap((r) =>
            r.cells
              .filter((c) => c.key === this.#selectedKey!.token)
              .map((c) => ({
                surfaceLabel: r.row.label,
                surfaceClass: r.surfaceClass,
                tokenClass: c.cls,
                achieved: c.achieved,
                target: c.target,
                status: c.status,
              })),
          )[0] ?? null)
      : null;

    return html`
      <div class=${`axm-inst axm-validity-grid specimen-wide border-decorative ${hueClass}`}>
        <div class="axm-vg-toolbar surface-workspace border-decorative">
          <fieldset class="segmented radio-segmented">
            <legend class="sr-only">Matrix atmosphere</legend>
            ${(["none", "brand", "accent"] as const).map(
              (opt) => html`
                <label class="seg-radio">
                  <input
                    type="radio"
                    name=${`${this.instanceId}-vg-atm`}
                    value=${opt}
                    .checked=${this.#atmosphere === opt}
                    @change=${() => {
                      this.#atmosphere = opt;
                      this.requestUpdate();
                    }}
                  />
                  <span>${opt === "none" ? "Neutral" : opt === "brand" ? "Brand" : "Accent"}</span>
                </label>
              `,
            )}
          </fieldset>
          <span class="axm-vg-hint text-subtle">
            Select any cell to inspect its classes and APCA score
          </span>
        </div>

        <div class="axm-vg-scroll">
          <table class="axm-vg-table">
            <colgroup>
              <col span="1" />
            </colgroup>
            <colgroup>
              <col span="4" />
            </colgroup>
            <colgroup>
              <col span="3" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" class="axm-vg-corner">Surface</th>
                <th scope="colgroup" colspan="4" class="axm-vg-group">Text grades</th>
                <th scope="colgroup" colspan="3" class="axm-vg-group">Border tiers</th>
              </tr>
              <tr>
                <th scope="col" class="axm-vg-corner sr-only">Surface name</th>
                ${VG_TEXT_TOKENS.map(
                  (t) => html`<th scope="col" class="axm-vg-col">${litTokenPill(t.label)}</th>`,
                )}
                ${VG_BORDER_TOKENS.map(
                  (t) => html`<th scope="col" class="axm-vg-col">${litTokenPill(t.label)}</th>`,
                )}
              </tr>
            </thead>
            <tbody>
              ${computedRows.map(
                ({ row, surfaceClass, cells }) => html`
                  <tr>
                    <th scope="row" class="axm-vg-row-head">
                      <span class="text-high axm-vg-row-name">${row.label}</span>
                      <span class="text-subtlest axm-vg-row-pol">${row.polarity}</span>
                    </th>
                    ${cells.map((cell) => {
                      const isSelected =
                        this.#selectedKey?.surface === row.slug &&
                        this.#selectedKey?.token === cell.key;
                      const glyph =
                        cell.status === "met" ? "\u2713" : cell.status === "close" ? "~" : "!";
                      return html`
                        <td class="axm-vg-td">
                          <button
                            type="button"
                            class=${`axm-vg-cell-btn axm-vg-${cell.status}`}
                            aria-pressed=${String(isSelected)}
                            aria-label=${`${row.label} with .${cell.cls}: APCA Lc ${cell.achieved}, target ${cell.target}, ${cell.status}`}
                            @click=${() => {
                              this.#selectedKey = isSelected
                                ? null
                                : { surface: row.slug, token: cell.key };
                              this.requestUpdate();
                            }}
                          >
                            <span class=${`axm-vg-swatch ${surfaceClass}`}>
                              ${cell.type === "text"
                                ? html`<span class=${cell.cls} aria-hidden="true">Aa</span>`
                                : html`<span
                                    class=${`axm-vg-border-sample ${cell.cls}`}
                                    aria-hidden="true"
                                  ></span>`}
                            </span>
                            <span class="axm-vg-score mono">
                              <span class="axm-vg-status-icon" aria-hidden="true">${glyph}</span
                              >${cell.achieved}
                            </span>
                          </button>
                        </td>
                      `;
                    })}
                  </tr>
                `,
              )}
            </tbody>
          </table>
        </div>

        <div
          class="axm-vg-detail surface-workspace border-decorative"
          role="status"
          aria-live="polite"
        >
          ${liveSelected
            ? html`
                <span class="text-high">
                  <strong>${liveSelected.surfaceLabel}</strong> +
                  <code>.${liveSelected.tokenClass}</code>
                </span>
                ${litApcaBadge(liveSelected.achieved, {
                  target: liveSelected.target,
                  status: liveSelected.status,
                })}
                <code class="axm-vg-snippet text-subtle">
                  class="${liveSelected.surfaceClass} ${liveSelected.tokenClass}"
                </code>
              `
            : html`<span class="text-subtle">
                Select any matrix cell to inspect its surface/token pair and APCA target.
              </span>`}
        </div>
      </div>
    `;
  }
}
