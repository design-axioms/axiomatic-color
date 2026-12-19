import { describe, expect, it } from "vitest";
import { createThemeBuilder, resolveRootIsDark } from "./browser.ts";

describe("resolveRootIsDark", () => {
  it("returns false for explicit light regardless of OS preference", () => {
    expect(resolveRootIsDark("light", false)).toBe(false);
    expect(resolveRootIsDark("light", true)).toBe(false);
    expect(resolveRootIsDark("only light", true)).toBe(false);
  });

  it("returns true for explicit dark regardless of OS preference", () => {
    expect(resolveRootIsDark("dark", false)).toBe(true);
    expect(resolveRootIsDark("dark", true)).toBe(true);
    expect(resolveRootIsDark("only dark", false)).toBe(true);
  });

  it("consults OS prefers-color-scheme when both light and dark are declared", () => {
    expect(resolveRootIsDark("light dark", false)).toBe(false);
    expect(resolveRootIsDark("light dark", true)).toBe(true);
    expect(resolveRootIsDark("dark light", false)).toBe(false);
    expect(resolveRootIsDark("dark light", true)).toBe(true);
  });

  it("keeps normal and empty schemes on the light branch even when OS prefers dark", () => {
    expect(resolveRootIsDark("normal", false)).toBe(false);
    expect(resolveRootIsDark("normal", true)).toBe(false);
    expect(resolveRootIsDark("", false)).toBe(false);
    expect(resolveRootIsDark("", true)).toBe(false);
  });
});

describe("createThemeBuilder", () => {
  it("watches data-theme and flips spotlight + co-polar spotlight-* subsurfaces while re-inverting nested spotlights", () => {
    interface FakeEl {
      classList: Set<string>;
      style: { colorScheme: string };
      dataset: { theme?: string };
      parentElement: FakeEl | null;
      children: FakeEl[];
      matches(selector: string): boolean;
      querySelectorAll(selector: string): FakeEl[];
      append(...els: FakeEl[]): void;
    }

    const makeEl = (classes: string[] = []): FakeEl => {
      const el: FakeEl = {
        classList: new Set(classes),
        style: { colorScheme: "" },
        dataset: {},
        parentElement: null,
        children: [],
        matches(sel) {
          const parts = sel.split(",").map((s) => s.trim());
          return parts.some((part) => {
            if (part === ".surface-spotlight") return this.classList.has("surface-spotlight");
            if (part === '[class*="surface-spotlight-"]') {
              return Array.from(this.classList).some((c) => c.includes("surface-spotlight-"));
            }
            return false;
          });
        },
        querySelectorAll(sel) {
          const out: FakeEl[] = [];
          const visit = (node: FakeEl) => {
            for (const c of node.children) {
              if (c.matches(sel)) out.push(c);
              visit(c);
            }
          };
          visit(this);
          return out;
        },
        append(...els) {
          for (const c of els) {
            c.parentElement = this;
            this.children.push(c);
          }
        },
      };
      return el;
    };

    const observedFilters: Array<string[] | undefined> = [];
    const callbacks: Array<() => void> = [];
    const prevMO = globalThis.MutationObserver;
    const prevGCS = globalThis.getComputedStyle;
    try {
      (globalThis as { MutationObserver: unknown }).MutationObserver = class {
        constructor(cb: () => void) {
          callbacks.push(cb);
        }
        observe(_target: unknown, opts?: MutationObserverInit) {
          observedFilters.push(opts?.attributeFilter);
        }
        disconnect() {}
      };
      (globalThis as { getComputedStyle: unknown }).getComputedStyle = () => ({
        colorScheme: "light",
      });

      const root = makeEl();
      const spotlight = makeEl(["surface-spotlight"]);
      const card = makeEl(["surface-spotlight-card"]);
      const action = makeEl(["surface-spotlight-action"]);
      const nestedSpotlight = makeEl(["surface-spotlight"]);
      const nestedCard = makeEl(["surface-spotlight-card"]);
      spotlight.append(card, action, nestedSpotlight);
      nestedSpotlight.append(nestedCard);
      root.append(spotlight);

      const builder = createThemeBuilder({ root: root as unknown as Element });

      expect(observedFilters[0]).toContain("data-theme");
      // Light root -> spotlight & co-polar subsurfaces are dark; nested spotlight & its card are light
      expect(spotlight.style.colorScheme).toBe("dark");
      expect(card.style.colorScheme).toBe("dark");
      expect(action.style.colorScheme).toBe("dark");
      expect(nestedSpotlight.style.colorScheme).toBe("light");
      expect(nestedCard.style.colorScheme).toBe("light");

      // Switch root to dark via data-theme="dark" and notify style observer
      root.dataset.theme = "dark";
      callbacks[0]!();

      expect(spotlight.style.colorScheme).toBe("light");
      expect(card.style.colorScheme).toBe("light");
      expect(action.style.colorScheme).toBe("light");
      expect(nestedSpotlight.style.colorScheme).toBe("dark");
      expect(nestedCard.style.colorScheme).toBe("dark");

      builder.destroy();
    } finally {
      globalThis.MutationObserver = prevMO;
      globalThis.getComputedStyle = prevGCS;
    }
  });
});
