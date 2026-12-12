/**
 * Pure static Light-DOM HTML and DOM helpers for Axiomatic Color token pills
 * and APCA contrast badges.
 *
 * Zero UI framework dependencies — safe in Node build scripts and browsers.
 */

export type ColorTokenKind = "surface" | "text" | "border" | "hue" | "wildcard" | "generic";
export type ColorTokenGroup = "surface" | "text" | "border" | "hue";
export type ApcaStatus = "met" | "close" | "unmet" | "info";

export interface ClassifiedColorToken {
  readonly kind: ColorTokenKind;
  readonly group?: ColorTokenGroup;
  readonly bareClass: string | null;
}

export interface ApcaBadgeOptions {
  readonly target?: number;
  readonly label?: string;
  readonly status?: ApcaStatus;
  /** Optional link destination (e.g. `/color/reference/apca/`). Emits `<a>` when set. */
  readonly href?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

const VALID_APCA_STATUSES = new Set<ApcaStatus>(["met", "close", "unmet", "info"]);

function parseApcaStatus(raw: string | undefined): ApcaStatus | undefined {
  if (raw !== undefined && VALID_APCA_STATUSES.has(raw as ApcaStatus)) {
    return raw as ApcaStatus;
  }
  return undefined;
}

/**
 * Classify a token name (e.g. `.surface-card`, `.text-subtle`, `.border-*`,
 * `.hue-brand`) into its self-demonstrating Color token category.
 */
export function classifyColorToken(raw: string): ClassifiedColorToken {
  const clean = raw.trim().replace(/^\./, "");
  if (clean === "surface-*") return { kind: "wildcard", group: "surface", bareClass: null };
  if (clean === "text-*") return { kind: "wildcard", group: "text", bareClass: null };
  if (clean === "border-*") return { kind: "wildcard", group: "border", bareClass: null };
  if (clean === "hue-*") return { kind: "wildcard", group: "hue", bareClass: null };
  if (/^surface-[\w-]+$/.test(clean)) {
    return { kind: "surface", group: "surface", bareClass: clean };
  }
  if (/^text-[\w-]+$/.test(clean)) {
    return { kind: "text", group: "text", bareClass: clean };
  }
  if (/^border-[\w-]+$/.test(clean)) {
    return { kind: "border", group: "border", bareClass: clean };
  }
  if (/^hue-[\w-]+$/.test(clean)) {
    return { kind: "hue", group: "hue", bareClass: clean };
  }
  return { kind: "generic", bareClass: null };
}

/**
 * Render a 0 KB static Light-DOM HTML string for a Color token pill.
 * Color tokens wear their real `@design-axioms/color` class so mode, High Contrast,
 * and Forced Colors updates happen purely in CSS.
 */
export function renderTokenPillHtml(displayText: string, tokenHint?: string): string {
  const { kind, group, bareClass } = classifyColorToken(tokenHint ?? displayText);
  const label = escapeHtml(displayText);

  if (kind === "surface" && bareClass) {
    return `<span class="axm-token-pill axm-token-surface ${escapeHtml(bareClass)} border-decorative"><code class="text-high">${label}</code></span>`;
  }
  if (kind === "hue" && bareClass) {
    return `<span class="axm-token-pill axm-token-hue surface-card ${escapeHtml(bareClass)} border-decorative"><code class="text-high">${label}</code></span>`;
  }
  if (kind === "text" && bareClass) {
    return `<span class="axm-token-pill axm-token-text surface-card border-decorative"><span class="axm-token-glyph ${escapeHtml(bareClass)}" aria-hidden="true">A</span><code class="text-strong">${label}</code></span>`;
  }
  if (kind === "border" && bareClass) {
    return `<span class="axm-token-pill axm-token-border surface-card border-decorative"><span class="axm-token-swatch ${escapeHtml(bareClass)}" aria-hidden="true"></span><code class="text-strong">${label}</code></span>`;
  }
  if (kind === "wildcard" && group) {
    return `<span class="axm-token-pill axm-token-wildcard surface-card border-decorative" data-token-group="${group}"><span class="axm-token-dot" aria-hidden="true"></span><code class="text-strong">${label}</code></span>`;
  }
  return `<span class="axm-token-pill surface-workspace border-decorative"><code class="text-strong">${label}</code></span>`;
}

/**
 * Build a Light-DOM `<span>` token pill element for dynamic browser instruments.
 */
export function createTokenPill(displayText: string, tokenHint?: string): HTMLSpanElement {
  const { kind, group, bareClass } = classifyColorToken(tokenHint ?? displayText);
  const pill = document.createElement("span");

  if (kind === "surface" && bareClass) {
    pill.className = `axm-token-pill axm-token-surface ${bareClass} border-decorative`;
    const code = document.createElement("code");
    code.className = "text-high";
    code.textContent = displayText;
    pill.append(code);
    return pill;
  }

  if (kind === "hue" && bareClass) {
    pill.className = `axm-token-pill axm-token-hue surface-card ${bareClass} border-decorative`;
    const code = document.createElement("code");
    code.className = "text-high";
    code.textContent = displayText;
    pill.append(code);
    return pill;
  }

  if (kind === "text" && bareClass) {
    pill.className = "axm-token-pill axm-token-text surface-card border-decorative";
    const glyph = document.createElement("span");
    glyph.className = `axm-token-glyph ${bareClass}`;
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = "A";
    const code = document.createElement("code");
    code.className = "text-strong";
    code.textContent = displayText;
    pill.append(glyph, code);
    return pill;
  }

  if (kind === "border" && bareClass) {
    pill.className = "axm-token-pill axm-token-border surface-card border-decorative";
    const swatch = document.createElement("span");
    swatch.className = `axm-token-swatch ${bareClass}`;
    swatch.setAttribute("aria-hidden", "true");
    const code = document.createElement("code");
    code.className = "text-strong";
    code.textContent = displayText;
    pill.append(swatch, code);
    return pill;
  }

  if (kind === "wildcard" && group) {
    pill.className = "axm-token-pill axm-token-wildcard surface-card border-decorative";
    pill.dataset.tokenGroup = group;
    const dot = document.createElement("span");
    dot.className = "axm-token-dot";
    dot.setAttribute("aria-hidden", "true");
    const code = document.createElement("code");
    code.className = "text-strong";
    code.textContent = displayText;
    pill.append(dot, code);
    return pill;
  }

  pill.className = "axm-token-pill surface-workspace border-decorative";
  const code = document.createElement("code");
  code.className = "text-strong";
  code.textContent = displayText;
  pill.append(code);
  return pill;
}

export function resolveApcaStatus(
  value: number,
  options?: Pick<ApcaBadgeOptions, "target" | "status">,
): ApcaStatus {
  const validOverride = parseApcaStatus(options?.status);
  if (validOverride) return validOverride;
  const rounded = Math.round(value);
  const target = options?.target;
  if (!target) return "info";
  if (rounded >= target) return "met";
  if (rounded >= target * 0.9) return "close";
  return "unmet";
}

function apcaIconHtml(status: ApcaStatus): string {
  if (status === "met") {
    return (
      '<svg class="apca-icon" viewBox="0 0 12 12" fill="none" aria-hidden="true">' +
      '<circle cx="6" cy="6" r="5" stroke="currentColor" stroke-width="1.2" />' +
      '<path d="M3.5 6L5.5 8L8.5 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" />' +
      "</svg>"
    );
  }
  if (status === "close") {
    return (
      '<svg class="apca-icon" viewBox="0 0 12 12" fill="none" aria-hidden="true">' +
      '<circle cx="6" cy="6" r="5" stroke="currentColor" stroke-width="1.2" />' +
      '<path d="M4 6.5Q6 5 8 6.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />' +
      "</svg>"
    );
  }
  return (
    '<svg class="apca-icon" viewBox="0 0 12 12" fill="none" aria-hidden="true">' +
    '<path d="M6 1.5L11 10.5H1Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />' +
    '<path d="M6 5.2V7.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />' +
    '<circle cx="6" cy="8.8" r="0.65" fill="currentColor" />' +
    "</svg>"
  );
}

export function apcaBadgeClasses(status: ApcaStatus): string {
  const hueClass =
    status === "met"
      ? "hue-success"
      : status === "close"
        ? "hue-warning"
        : status === "unmet"
          ? "hue-error"
          : "";
  return [
    "apca-badge",
    `apca-${status}`,
    "surface-card",
    hueClass,
    "text-high",
    "border-interactive",
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Render a 0 KB static Light-DOM HTML string for an APCA contrast badge.
 */
export function renderApcaBadgeHtml(value: number, options?: ApcaBadgeOptions): string {
  const rounded = Math.round(value);
  const status = resolveApcaStatus(rounded, options);
  const title = `APCA Lc ${rounded}${options?.target ? ` (target: Lc ${options.target})` : ""}`;
  const labelHtml = options?.label
    ? `<span class="apca-label">${escapeHtml(options.label)}</span>`
    : "";
  const inner = `${apcaIconHtml(status)}<span class="apca-value">Lc ${rounded}</span>${labelHtml}`;
  const cls = apcaBadgeClasses(status);
  if (options?.href) {
    return `<a class="${cls}" href="${escapeHtml(options.href)}" title="${escapeHtml(title)}">${inner}</a>`;
  }
  return `<span class="${cls}" title="${escapeHtml(title)}">${inner}</span>`;
}

/**
 * Render an APCA contrast badge into an existing DOM host element (safe DOM
 * creation, zero raw HTML injection).
 */
export function renderApcaBadge(
  host: HTMLElement,
  value: number,
  options?: Omit<ApcaBadgeOptions, "href">,
): void {
  const rounded = Math.round(value);
  const target = options?.target;
  const status = resolveApcaStatus(rounded, options);

  host.className = apcaBadgeClasses(status);
  host.title = `APCA Lc ${rounded}${target ? ` (target: Lc ${target})` : ""}`;

  const svgNS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "apca-icon");
  svg.setAttribute("viewBox", "0 0 12 12");
  svg.setAttribute("fill", "none");
  svg.setAttribute("aria-hidden", "true");

  if (status === "met") {
    const circle = document.createElementNS(svgNS, "circle");
    circle.setAttribute("cx", "6");
    circle.setAttribute("cy", "6");
    circle.setAttribute("r", "5");
    circle.setAttribute("stroke", "currentColor");
    circle.setAttribute("stroke-width", "1.2");
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", "M3.5 6L5.5 8L8.5 4");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.3");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(circle, path);
  } else if (status === "close") {
    const circle = document.createElementNS(svgNS, "circle");
    circle.setAttribute("cx", "6");
    circle.setAttribute("cy", "6");
    circle.setAttribute("r", "5");
    circle.setAttribute("stroke", "currentColor");
    circle.setAttribute("stroke-width", "1.2");
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", "M4 6.5Q6 5 8 6.5");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.3");
    path.setAttribute("stroke-linecap", "round");
    svg.append(circle, path);
  } else {
    const tri = document.createElementNS(svgNS, "path");
    tri.setAttribute("d", "M6 1.5L11 10.5H1Z");
    tri.setAttribute("stroke", "currentColor");
    tri.setAttribute("stroke-width", "1.2");
    tri.setAttribute("stroke-linejoin", "round");
    const line = document.createElementNS(svgNS, "path");
    line.setAttribute("d", "M6 5.2V7.2");
    line.setAttribute("stroke", "currentColor");
    line.setAttribute("stroke-width", "1.3");
    line.setAttribute("stroke-linecap", "round");
    const dot = document.createElementNS(svgNS, "circle");
    dot.setAttribute("cx", "6");
    dot.setAttribute("cy", "8.8");
    dot.setAttribute("r", "0.65");
    dot.setAttribute("fill", "currentColor");
    svg.append(tri, line, dot);
  }

  const valSpan = document.createElement("span");
  valSpan.className = "apca-value";
  valSpan.textContent = `Lc ${rounded}`;

  host.replaceChildren(svg, valSpan);

  if (options?.label) {
    const lblSpan = document.createElement("span");
    lblSpan.className = "apca-label";
    lblSpan.textContent = options.label;
    host.append(lblSpan);
  }
}

export interface CompileColorDocOptions {
  /** Destination for compiled `<ApcaBadge>` links. Omit for non-linked `<span>` badges. */
  readonly apcaReferenceHref?: string;
}

/**
 * Build-time transform that compiles `<Token name="..." />` and
 * `<ApcaBadge :value="95" :target="95" ... />` tags in Markdown into 0 KB static
 * Light-DOM HTML. Leaves fenced code blocks untouched.
 */
export function compileColorDocMarkup(markdown: string, options?: CompileColorDocOptions): string {
  const segments = markdown.split(/(```[\s\S]*?```)/g);
  return segments
    .map((segment, index) => {
      if (index % 2 === 1) return segment;
      return segment
        .replace(/<Token\s+name="([^"]+)"\s*\/>/g, (_match, name: string) =>
          renderTokenPillHtml(name, name),
        )
        .replace(/<ApcaBadge\s+([^>]+?)\s*\/>/g, (_match, attrs: string) => {
          const numAttr = (key: string): number | undefined => {
            const m = new RegExp(`:?${key}="([\\d.]+)"`).exec(attrs);
            return m ? Number(m[1]) : undefined;
          };
          const strAttr = (key: string): string | undefined => {
            const m = new RegExp(`(?:^|\\s)${key}="([^"]+)"`).exec(attrs);
            return m?.[1];
          };
          const value = numAttr("value");
          if (value === undefined || Number.isNaN(value)) return _match;
          const target = numAttr("target");
          const label = strAttr("label");
          const status = parseApcaStatus(strAttr("status"));
          const badgeOpts: ApcaBadgeOptions = {
            ...(target === undefined ? {} : { target }),
            ...(label === undefined ? {} : { label }),
            ...(status === undefined ? {} : { status }),
            ...(options?.apcaReferenceHref ? { href: options.apcaReferenceHref } : {}),
          };
          return renderApcaBadgeHtml(value, badgeOpts);
        });
    })
    .join("");
}
