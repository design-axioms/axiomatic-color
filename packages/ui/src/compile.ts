/**
 * Build-time static Light-DOM HTML compilers for Axiomatic Color docs:
 * - `<BorderPreview />`
 * - `<GradePreview />`
 * - `<PipelineDiagram />`
 * - `<LiveExample surface="..." :html="..." :code="..." />` (with optional
 *   build-time Shiki highlighting callback — zero runtime JS required).
 * - Rewrites interactive Vue tags (`<SurfaceTile />`, `<SurfaceMap />`,
 *   `<TaperCurve />`, `<PreferencesPreview />`, `<ValidityGrid />`,
 *   `<PaletteGrid />`) to their Light-DOM Lit custom elements.
 */
import { compileColorDocMarkup, escapeHtml, renderTokenPillHtml } from "./tokens.ts";

export interface CompileColorPageOptions {
  /** Destination for compiled `<ApcaBadge>` links (e.g. `../reference/apca.html`). */
  readonly apcaReferenceHref?: string;
  /** Optional build-time HTML syntax highlighter for `<LiveExample>` code blocks. */
  readonly highlightHtml?: (code: string) => string;
}

export function renderBorderPreviewHtml(): string {
  const token = (name: string) => renderTokenPillHtml(name, name);
  return [
    '<div class="axm-static-preview axm-border-preview hue-brand border-decorative">',
    '  <div class="axm-preview-panels">',
    '    <div class="axm-preview-panel surface-page">',
    '      <div class="axm-bp-specimen border-decorative">',
    `        <div class="axm-bp-head"><span class="text-high axm-bp-title">Decorative</span>${token(".border-decorative")}</div>`,
    '        <span class="text-subtle axm-bp-desc">Subtle container outlines</span>',
    "      </div>",
    '      <div class="axm-bp-specimen border-interactive">',
    `        <div class="axm-bp-head"><span class="text-high axm-bp-title">Interactive</span>${token(".border-interactive")}</div>`,
    '        <span class="text-subtle axm-bp-desc">Buttons, inputs, clickable elements</span>',
    "      </div>",
    '      <div class="axm-bp-specimen border-critical">',
    `        <div class="axm-bp-head"><span class="text-high axm-bp-title">Critical</span>${token(".border-critical")}</div>`,
    '        <span class="text-subtle axm-bp-desc">Error states, required fields</span>',
    "      </div>",
    "    </div>",
    '    <div class="axm-preview-panel surface-spotlight">',
    '      <div class="axm-bp-specimen border-decorative">',
    `        <div class="axm-bp-head"><span class="text-high axm-bp-title">Decorative</span>${token(".border-decorative")}</div>`,
    '        <span class="text-subtle axm-bp-desc">Same class, inverted surface</span>',
    "      </div>",
    '      <div class="axm-bp-specimen border-interactive">',
    `        <div class="axm-bp-head"><span class="text-high axm-bp-title">Interactive</span>${token(".border-interactive")}</div>`,
    '        <span class="text-subtle axm-bp-desc">Resolves per surface</span>',
    "      </div>",
    '      <div class="axm-bp-specimen border-critical">',
    `        <div class="axm-bp-head"><span class="text-high axm-bp-title">Critical</span>${token(".border-critical")}</div>`,
    '        <span class="text-subtle axm-bp-desc">Contrast target met on both</span>',
    "      </div>",
    "    </div>",
    "  </div>",
    '  <div class="axm-preview-footer surface-workspace border-decorative">',
    '    <span class="text-subtle axm-preview-note">Responds live to Theme in the header (Light, Dark, Brand, High contrast, Forced colors).</span>',
    "  </div>",
    "</div>",
  ].join("\n");
}

export function renderGradePreviewHtml(): string {
  const token = (name: string) => renderTokenPillHtml(name, name);
  const legend = [
    '      <div class="axm-gp-legend border-decorative">',
    `        <div class="axm-gp-legend-row"><span class="axm-gp-grade text-high">High</span>${token(".text-high")}</div>`,
    `        <div class="axm-gp-legend-row"><span class="axm-gp-grade text-strong">Strong</span>${token(".text-strong")}</div>`,
    `        <div class="axm-gp-legend-row"><span class="axm-gp-grade text-subtle">Subtle</span>${token(".text-subtle")}</div>`,
    `        <div class="axm-gp-legend-row"><span class="axm-gp-grade text-subtlest">Subtlest</span>${token(".text-subtlest")}</div>`,
    "      </div>",
  ].join("\n");
  return [
    '<div class="axm-static-preview axm-grade-preview hue-brand border-decorative">',
    '  <div class="axm-preview-panels">',
    '    <div class="axm-preview-panel surface-card">',
    '      <div class="axm-gp-article">',
    '        <p class="text-high axm-gp-heading">Dashboard Overview</p>',
    '        <p class="text-strong axm-gp-body">Your project has 12 deployments this week with 99.8% uptime across all regions.</p>',
    '        <p class="text-subtle axm-gp-secondary">3 deployments are pending review. Check the activity log for details.</p>',
    '        <span class="text-subtlest axm-gp-meta">Updated 2 minutes ago</span>',
    "      </div>",
    legend,
    "    </div>",
    '    <div class="axm-preview-panel surface-spotlight">',
    '      <div class="axm-gp-article">',
    '        <p class="text-high axm-gp-heading">New Feature Available</p>',
    '        <p class="text-strong axm-gp-body">Edge Functions now support streaming responses with automatic compression.</p>',
    '        <p class="text-subtle axm-gp-secondary">Available on Pro and Enterprise plans.</p>',
    '        <span class="text-subtlest axm-gp-meta">Announced today</span>',
    "      </div>",
    legend,
    "    </div>",
    "  </div>",
    '  <div class="axm-preview-footer surface-workspace border-decorative">',
    '    <span class="text-subtle axm-preview-note">Responds live to Theme in the header (Light, Dark, Brand, High contrast, Forced colors).</span>',
    "  </div>",
    "</div>",
  ].join("\n");
}

export function renderPipelineDiagramHtml(): string {
  const stages = [
    { name: "Config", items: ["Scales", "Surfaces & Roles", "Targets", "Key Colors"] },
    {
      name: "Solver",
      items: ["Lookup lightness", "Solve text & borders", "Check distinction", "Diagnostics"],
    },
    {
      name: "CSS",
      items: ["light-dark()", "oklch() + Taper", "prefers-contrast", "forced-colors"],
    },
    {
      name: "Runtime",
      items: ["ThemeBuilder", "color-scheme", "Constructible sheets", "Custom elements"],
    },
  ];
  const cards = stages
    .map(
      (stage) =>
        `    <div class="axm-pl-stage surface-card border-decorative"><span class="text-high axm-pl-name">${escapeHtml(stage.name)}</span><ul class="axm-pl-items">${stage.items.map((item) => `<li class="text-subtle axm-pl-item">${escapeHtml(item)}</li>`).join("")}</ul></div>`,
    )
    .join("\n");
  return [
    '<div class="axm-static-preview axm-pipeline surface-workspace hue-brand border-decorative">',
    '  <div class="axm-pl-flow">',
    cards,
    "  </div>",
    "</div>",
  ].join("\n");
}

function unescapeJsTemplate(raw: string): string {
  return raw
    .replaceAll('\\"', '"')
    .replaceAll("\\'", "'")
    .replaceAll("\\n", "\n")
    .replaceAll("\\t", "\t")
    .replaceAll("\\\\", "\\");
}

function extractLiveExampleProp(attrs: string, name: string): string | undefined {
  // Match :prop='`...`' or :prop="`...`" or prop="..."
  const boundSingle = new RegExp(`:${name}='\`([\\s\\S]*?)\`'`).exec(attrs);
  if (boundSingle) return unescapeJsTemplate(boundSingle[1]!);
  const boundDouble = new RegExp(`:${name}="\`([\\s\\S]*?)\`"`).exec(attrs);
  if (boundDouble) return unescapeJsTemplate(boundDouble[1]!);
  const plainDouble = new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs);
  if (plainDouble) return plainDouble[1]!;
  const plainSingle = new RegExp(`(?:^|\\s)${name}='([^']*)'`).exec(attrs);
  if (plainSingle) return plainSingle[1]!;
  return undefined;
}

export function renderLiveExampleHtml(
  surface: string,
  previewHtml: string,
  codeText: string,
  highlightHtml?: (code: string) => string,
): string {
  const safeSurface = /^surface-[\w-]+$/.test(surface) ? surface : "surface-page";
  const highlighted = highlightHtml
    ? highlightHtml(codeText)
    : `<pre class="axm-le-pre"><code>${escapeHtml(codeText)}</code></pre>`;
  return [
    '<div class="axm-live-example hue-brand border-decorative">',
    `  <div class="axm-le-stage ${safeSurface}">${previewHtml.trim()}</div>`,
    '  <details class="axm-le-details surface-workspace border-decorative">',
    '    <summary class="axm-le-summary text-subtle">View HTML</summary>',
    `    <div class="axm-le-code">${highlighted}</div>`,
    "  </details>",
    "</div>",
  ].join("\n");
}

/**
 * Compiles a Color documentation Markdown file for Typebook:
 * - Static `<Token>`, `<ApcaBadge>`, `<BorderPreview>`, `<GradePreview>`,
 *   `<PipelineDiagram>`, and `<LiveExample>` → 0 KB Light-DOM HTML.
 * - Interactive Vue component tags → Light-DOM Lit custom elements.
 * - Leaves fenced code blocks untouched.
 */
export function compileColorDocPage(markdown: string, options?: CompileColorPageOptions): string {
  const withTokens = compileColorDocMarkup(
    markdown,
    options?.apcaReferenceHref ? { apcaReferenceHref: options.apcaReferenceHref } : undefined,
  );
  const segments = withTokens.split(/(```[\s\S]*?```)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment
        .replace(/<BorderPreview\s*\/>/g, () => renderBorderPreviewHtml())
        .replace(/<GradePreview\s*\/>/g, () => renderGradePreviewHtml())
        .replace(/<PipelineDiagram\s*\/>/g, () => renderPipelineDiagramHtml())
        .replace(/<LiveExample\b([\s\S]*?)\/>/g, (full, attrs: string) => {
          const surface = extractLiveExampleProp(attrs, "surface") ?? "surface-page";
          const htmlProp = extractLiveExampleProp(attrs, "html");
          const codeProp = extractLiveExampleProp(attrs, "code");
          if (htmlProp === undefined) return full;
          return renderLiveExampleHtml(
            surface,
            htmlProp,
            codeProp ?? htmlProp,
            options?.highlightHtml,
          );
        })
        .replace(/<SurfaceTile\s+([^>]*?)\/>/g, (_m, attrs: string) => {
          const hideControls = attrs.includes(':show-controls="false"') ? ' hide-controls=""' : "";
          return `<axm-surface-tile${hideControls}></axm-surface-tile>`;
        })
        .replace(/<SurfaceTile\s*\/>/g, "<axm-surface-tile></axm-surface-tile>")
        .replace(/<SurfaceMap\s*\/>/g, "<axm-surface-map></axm-surface-map>")
        .replace(/<TaperCurve\s*\/>/g, "<axm-taper-curve></axm-taper-curve>")
        .replace(
          /<PreferencesPreview\s*\/>/g,
          "<axm-preferences-preview></axm-preferences-preview>",
        )
        .replace(/<ValidityGrid\s*\/>/g, "<axm-validity-grid></axm-validity-grid>")
        .replace(/<PaletteGrid\s*\/>/g, "<axm-palette-grid></axm-palette-grid>");
    })
    .join("");
}
