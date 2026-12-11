/**
 * Six interactive Light-DOM Lit instruments for `@design-axioms/color-ui`:
 * - `<axm-surface-tile>` — nested polarity composition with inline hue/chroma/mode controls
 * - `<axm-surface-map>` — live 7-surface polarity & lightness map
 * - `<axm-taper-curve>` — interactive bicone chroma-taper SVG diagram
 * - `<axm-preferences-preview>` — Default / High contrast / Forced colors preview
 * - `<axm-validity-grid>` — WCAG-clean Surface × Token contrast matrix
 * - `<axm-palette-grid>` — WCAG-clean interactive palette contrast explorer
 *
 * All six render in Light DOM (`createRenderRoot() { return this; }`) and
 * subscribe to the single shared `ReactiveThemeController` (zero duplicate
 * `solve()` / `generateCSS()` loops).
 */
import { LitElement, html, nothing } from "lit";
import {
  DEFAULT_CONFIG,
  TEXT_GRADES,
  contrastForPair,
  formatOklchHex,
  parseKeyColor,
  type SolvedSurface,
  type SolverOutput,
} from "@design-axioms/color/browser";
import {
  initReactiveThemeController,
  type AccessibilityRegime,
  type ReactiveThemeController,
} from "./theme-controller.ts";
import { resolveApcaStatus } from "./tokens.ts";

// ---------------------------------------------------------------------------
// Shared base & helpers
// ---------------------------------------------------------------------------

abstract class AxmColorInstrument extends LitElement {
  controller?: ReactiveThemeController;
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

  protected solvedMode(output: SolverOutput): readonly SolvedSurface[] {
    return this.getController().isDark() ? output.dark.surfaces : output.light.surfaces;
  }
}

function surfaceMetaList(ctrl: ReactiveThemeController) {
  const config = ctrl.theme.getConfig();
  const output = ctrl.getSolvedOutput();
  const modeSurfaces = ctrl.isDark() ? output.dark.surfaces : output.light.surfaces;
  const rows: Array<{
    slug: string;
    label: string;
    polarity: "page" | "inverted";
    solved: SolvedSurface;
  }> = [];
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

function renderInlinePill(name: string) {
  const clean = name.replace(/^\./, "");
  if (clean.startsWith("surface-")) {
    return html`<span class=${`axm-token-pill axm-token-surface ${clean} border-decorative`}
      ><code class="text-high">${name}</code></span
    >`;
  }
  if (clean.startsWith("text-")) {
    return html`<span class="axm-token-pill axm-token-text surface-card border-decorative"
      ><span class=${`axm-token-glyph ${clean}`} aria-hidden="true">A</span
      ><code class="text-strong">${name}</code></span
    >`;
  }
  if (clean.startsWith("border-")) {
    return html`<span class="axm-token-pill axm-token-border surface-card border-decorative"
      ><span class=${`axm-token-swatch ${clean}`} aria-hidden="true"></span
      ><code class="text-strong">${name}</code></span
    >`;
  }
  return html`<span class="axm-token-pill surface-workspace border-decorative"
    ><code class="text-strong">${name}</code></span
  >`;
}

function renderInlineApcaBadge(
  value: number,
  target?: number,
  statusOverride?: "met" | "close" | "unmet" | "info",
  label?: string,
) {
  const rounded = Math.round(value);
  const status = resolveApcaStatus(rounded, {
    ...(target === undefined ? {} : { target }),
    ...(statusOverride === undefined ? {} : { status: statusOverride }),
  });
  const title = `APCA Lc ${rounded}${target ? ` (target: Lc ${target})` : ""}`;
  return html`
    <span class=${`apca-badge apca-${status}`} title=${title}>
      <span class="apca-value">Lc ${rounded}</span>
      ${label ? html`<span class="apca-label">${label}</span>` : nothing}
    </span>
  `;
}

function renderBrandStrip(ctrl: ReactiveThemeController, idPrefix: string) {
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
      nextChroma <= 0.002 ? "#808080" : formatOklchHex(0.6, nextChroma, parsed.hue),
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

// ---------------------------------------------------------------------------
// 1. <axm-surface-tile>
// ---------------------------------------------------------------------------

export class AxmSurfaceTile extends AxmColorInstrument {
  override render() {
    const ctrl = this.getController();
    const hideControls = this.hasAttribute("hide-controls");
    const bySlug = new Map(surfaceMetaList(ctrl).map((s) => [s.slug, s.solved]));
    const fmt = (slug: string) => (bySlug.get(slug)?.lightness ?? 0).toFixed(3);

    return html`
      <div class="axm-inst axm-surface-tile hue-brand border-decorative">
        ${hideControls ? nothing : renderBrandStrip(ctrl, "axm-st")}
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

// ---------------------------------------------------------------------------
// 2. <axm-surface-map>
// ---------------------------------------------------------------------------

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
              ${renderInlinePill(".surface-page")}
            </div>
            <span class="axm-sm-l mono text-subtlest">L=${fmt("page")}</span>
          </div>
          <div class="axm-sm-workspace surface-workspace">
            <div class="axm-sm-head">
              <div class="axm-sm-title">
                <span class="axm-sm-name text-high">Workspace</span>
                <span class="axm-sm-role text-subtlest">Elevated work area</span>
                ${renderInlinePill(".surface-workspace")}
              </div>
              <span class="axm-sm-l mono text-subtlest">L=${fmt("workspace")}</span>
            </div>
            <div class="axm-sm-cards">
              <div class="axm-sm-card surface-card">
                <div class="axm-sm-title">
                  <span class="axm-sm-name text-high">Card</span>
                  <span class="axm-sm-role text-subtlest">Content container</span>
                  ${renderInlinePill(".surface-card")}
                </div>
                <span class="axm-sm-l mono text-subtlest">L=${fmt("card")}</span>
              </div>
              <div class="axm-sm-card surface-action hue-accent">
                <div class="axm-sm-title">
                  <span class="axm-sm-name text-high">Action</span>
                  <span class="axm-sm-role text-subtlest">Interactive element</span>
                  ${renderInlinePill(".surface-action")}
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
                  ${renderInlinePill(".surface-spotlight")}
                </div>
                <span class="axm-sm-l mono text-subtlest">L=${fmt("spotlight")}</span>
              </div>
              <div class="axm-sm-cards">
                <div class="axm-sm-card surface-spotlight-card">
                  <div class="axm-sm-title">
                    <span class="axm-sm-name text-high">Spotlight Card</span>
                    <span class="axm-sm-role text-subtlest">Content container</span>
                    ${renderInlinePill(".surface-spotlight-card")}
                  </div>
                  <span class="axm-sm-l mono text-subtlest">L=${fmt("spotlight-card")}</span>
                </div>
                <div class="axm-sm-card surface-spotlight-action hue-accent">
                  <div class="axm-sm-title">
                    <span class="axm-sm-name text-high">Spotlight Action</span>
                    <span class="axm-sm-role text-subtlest">Interactive element</span>
                    ${renderInlinePill(".surface-spotlight-action")}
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

// ---------------------------------------------------------------------------
// 3. <axm-taper-curve>
// ---------------------------------------------------------------------------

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
    for (let i = 0; i <= 40; i++) {
      const l = i / 40;
      stops.push(`${colorAt(l)} ${(l * 100).toFixed(1)}%`);
    }
    const gradient = `linear-gradient(to right, ${stops.join(", ")})`;

    const surfaces = surfaceMetaList(ctrl)
      .map((s) => ({ name: s.label, l: s.solved.lightness }))
      .toSorted((a, b) => a.l - b.l);

    return html`
      <div class="axm-inst axm-taper-curve surface-page border-decorative">
        ${renderBrandStrip(ctrl, "axm-tc")}
        <div class="axm-tc-strip-wrap">
          <div class="axm-tc-axis mono text-subtle">
            <span>L=0 (Dark)</span>
            <span>Peak chroma at L=0.5</span>
            <span>L=1 (Light)</span>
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
        <div class="axm-tc-surfaces">
          ${surfaces.map(
            (s) => html`
              <div class="axm-tc-item">
                <div class="axm-tc-pair border-decorative">
                  <span class="axm-tc-swatch" style=${`background: ${colorAt(s.l)}`}></span>
                  <span
                    class="axm-tc-swatch"
                    style=${`background: oklch(${s.l.toFixed(3)} 0 0)`}
                  ></span>
                </div>
                <span class="axm-tc-name text-high">${s.name}</span>
                <span class="axm-tc-pct mono text-subtle">${Math.round(taper(s.l) * 100)}%</span>
              </div>
            `,
          )}
        </div>
      </div>
    `;
  }
}

// ---------------------------------------------------------------------------
// 4. <axm-preferences-preview>
// ---------------------------------------------------------------------------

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
                    name="axm-pp-regime"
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
          <div class="axm-pp-legend">
            ${renderInlinePill(".text-high")} ${renderInlinePill(".text-strong")}
            ${renderInlinePill(".text-subtle")} ${renderInlinePill(".text-subtlest")}
            ${renderInlinePill(".border-interactive")} ${renderInlinePill(".surface-action")}
          </div>
        </div>
      </div>
    `;
  }
}

// ---------------------------------------------------------------------------
// 5. <axm-validity-grid> (WCAG-clean Surface × Token contrast matrix)
// ---------------------------------------------------------------------------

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

export class AxmValidityGrid extends AxmColorInstrument {
  #atmosphere: "none" | "brand" | "accent" = "none";
  #selectedCell: {
    surface: string;
    surfaceLabel: string;
    token: string;
    tokenClass: string;
    surfaceClass: string;
    achieved: number;
    target: number;
    status: "met" | "close" | "unmet";
  } | null = null;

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
                    name="axm-vg-atm"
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
          <span class="axm-vg-hint text-subtle"
            >Select any cell to inspect its classes and APCA score</span
          >
        </div>

        <div class="axm-vg-scroll">
          <table class="axm-vg-table">
            <thead>
              <tr>
                <th scope="col" class="axm-vg-corner">Surface</th>
                <th scope="colgroup" colspan="4" class="axm-vg-group">Text grades</th>
                <th scope="colgroup" colspan="3" class="axm-vg-group">Border tiers</th>
              </tr>
              <tr>
                <th scope="col" class="axm-vg-corner sr-only">Surface name</th>
                ${VG_TEXT_TOKENS.map(
                  (t) => html`<th scope="col" class="axm-vg-col">${renderInlinePill(t.label)}</th>`,
                )}
                ${VG_BORDER_TOKENS.map(
                  (t) => html`<th scope="col" class="axm-vg-col">${renderInlinePill(t.label)}</th>`,
                )}
              </tr>
            </thead>
            <tbody>
              ${surfaces.map((row) => {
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

                return html`
                  <tr>
                    <th scope="row" class="axm-vg-row-head">
                      <span class="text-high axm-vg-row-name">${row.label}</span>
                      <span class="text-subtlest axm-vg-row-pol">${row.polarity}</span>
                    </th>
                    ${cells.map((cell) => {
                      const isSelected =
                        this.#selectedCell?.surface === row.slug &&
                        this.#selectedCell?.token === cell.key;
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
                              this.#selectedCell = isSelected
                                ? null
                                : {
                                    surface: row.slug,
                                    surfaceLabel: row.label,
                                    token: cell.key,
                                    tokenClass: cell.cls,
                                    surfaceClass,
                                    achieved: cell.achieved,
                                    target: cell.target,
                                    status: cell.status,
                                  };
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
                `;
              })}
            </tbody>
          </table>
        </div>

        <div
          class="axm-vg-detail surface-workspace border-decorative"
          role="status"
          aria-live="polite"
        >
          ${this.#selectedCell
            ? html`
                <span class="text-high">
                  <strong>${this.#selectedCell.surfaceLabel}</strong> +
                  <code>.${this.#selectedCell.tokenClass}</code>
                </span>
                ${renderInlineApcaBadge(
                  this.#selectedCell.achieved,
                  this.#selectedCell.target,
                  this.#selectedCell.status,
                )}
                <code class="axm-vg-snippet text-subtle">
                  class="${this.#selectedCell.surfaceClass} ${this.#selectedCell.tokenClass}"
                </code>
              `
            : html`<span class="text-subtle"
                >Select any matrix cell to inspect its surface/token pair and APCA target.</span
              >`}
        </div>
      </div>
    `;
  }
}

// ---------------------------------------------------------------------------
// 6. <axm-palette-grid> (WCAG-clean interactive palette contrast explorer)
// ---------------------------------------------------------------------------

interface PaletteRow {
  readonly name: string;
  readonly steps: ReadonlyArray<{ readonly l: number; readonly css: string }>;
}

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

    const keyColors = config.keyColors ?? DEFAULT_CONFIG.keyColors ?? {};
    const parse = (key: string, fallbackHue: number, fallbackChroma: number) => {
      const parsed = keyColors[key] ? parseKeyColor(keyColors[key]!) : null;
      return parsed ?? { hue: fallbackHue, chroma: fallbackChroma };
    };
    const makeSteps = (hue: number, chroma: number) =>
      lightnesses.map((l) => {
        const taper = 1 - Math.abs(2 * l - 1);
        return { l, css: `oklch(${l.toFixed(3)} ${(chroma * taper).toFixed(3)} ${hue})` };
      });

    const brand = parse("brand", 288, 0.179);
    const accent = parse("accent", 221.7, 0.111);
    const success = parse("success", 149.6, 0.192);
    const warning = parse("warning", 86.0, 0.162);
    const error = parse("error", 25.3, 0.208);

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
                name="axm-pg-role"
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
                name="axm-pg-role"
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
                    const active = this.#pickTarget === "bg" ? isBg : isFg;
                    return html`
                      <button
                        type="button"
                        class=${`axm-pg-swatch ${isBg ? "is-bg" : ""} ${isFg ? "is-fg" : ""}`}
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
            ${renderInlineApcaBadge(lc, 95, status)}
            <span class="text-strong axm-pg-verdict-copy">${verdict}</span>
          </div>
        </div>
      </div>
    `;
  }
}

export function defineColorInstruments(): void {
  if (typeof customElements === "undefined") return;
  const defs: ReadonlyArray<readonly [string, CustomElementConstructor]> = [
    ["axm-surface-tile", AxmSurfaceTile],
    ["axm-surface-map", AxmSurfaceMap],
    ["axm-taper-curve", AxmTaperCurve],
    ["axm-preferences-preview", AxmPreferencesPreview],
    ["axm-validity-grid", AxmValidityGrid],
    ["axm-palette-grid", AxmPaletteGrid],
  ];
  for (const [name, ctor] of defs) {
    if (!customElements.get(name)) customElements.define(name, ctor);
  }
}
