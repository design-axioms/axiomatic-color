import { describe, expect, it } from "vitest";
import {
  classifyColorToken,
  compileColorDocMarkup,
  renderApcaBadgeHtml,
  renderTokenPillHtml,
  resolveApcaStatus,
} from "./tokens.ts";

describe("@design-axioms/color-ui/tokens", () => {
  it("classifies surface, text, border, hue, wildcard, and generic tokens", () => {
    expect(classifyColorToken(".surface-card")).toEqual({
      kind: "surface",
      group: "surface",
      bareClass: "surface-card",
    });
    expect(classifyColorToken(".text-subtle")).toEqual({
      kind: "text",
      group: "text",
      bareClass: "text-subtle",
    });
    expect(classifyColorToken(".border-interactive")).toEqual({
      kind: "border",
      group: "border",
      bareClass: "border-interactive",
    });
    expect(classifyColorToken(".hue-brand")).toEqual({
      kind: "hue",
      group: "hue",
      bareClass: "hue-brand",
    });
    expect(classifyColorToken(".surface-*")).toEqual({
      kind: "wildcard",
      group: "surface",
      bareClass: null,
    });
    expect(classifyColorToken("unknown")).toEqual({
      kind: "generic",
      bareClass: null,
    });
  });

  it("renders accessible Light-DOM HTML for token pills with aria-hidden previews", () => {
    const surface = renderTokenPillHtml(".surface-card");
    expect(surface).toContain("axm-token-surface surface-card border-decorative");
    expect(surface).toContain('<code class="text-high">.surface-card</code>');

    const text = renderTokenPillHtml(".text-subtle");
    expect(text).toContain('<span class="axm-token-glyph text-subtle" aria-hidden="true">A</span>');

    const border = renderTokenPillHtml(".border-interactive");
    expect(border).toContain(
      '<span class="axm-token-swatch border-interactive" aria-hidden="true"></span>',
    );

    const wildcard = renderTokenPillHtml(".surface-*");
    expect(wildcard).toContain('data-token-group="surface"');
    expect(wildcard).toContain('<span class="axm-token-dot" aria-hidden="true"></span>');
  });

  it("computes APCA badge status and renders static Light-DOM badges", () => {
    expect(resolveApcaStatus(95, { target: 95 })).toBe("met");
    expect(resolveApcaStatus(88, { target: 95 })).toBe("close");
    expect(resolveApcaStatus(60, { target: 95 })).toBe("unmet");
    expect(resolveApcaStatus(72)).toBe("info");

    const linked = renderApcaBadgeHtml(95, {
      target: 95,
      label: "Body",
      href: "/color/reference/apca/",
    });
    expect(linked).toContain(
      '<a class="apca-badge apca-met surface-card hue-success text-high border-interactive" href="/color/reference/apca/"',
    );
    expect(linked).toContain('aria-hidden="true"');
    expect(linked).toContain('<span class="apca-value">Lc 95</span>');
    expect(linked).toContain('<span class="apca-label">Body</span>');
  });

  it("compiles <Token> and <ApcaBadge> in Markdown while skipping fenced code blocks", () => {
    const input = [
      'Use <Token name=".surface-card" /> with <ApcaBadge :value="95" :target="95" />.',
      "",
      "```html",
      '<Token name=".surface-card" />',
      "```",
    ].join("\n");
    const output = compileColorDocMarkup(input, { apcaReferenceHref: "/color/reference/apca/" });
    expect(output).toContain("axm-token-surface surface-card");
    expect(output).toContain('href="/color/reference/apca/"');
    expect(output).toContain('```html\n<Token name=".surface-card" />\n```');
  });
});
