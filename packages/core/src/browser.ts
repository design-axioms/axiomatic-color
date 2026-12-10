/// <reference lib="dom" />

import { DEFAULT_CONFIG } from "./defaults.ts";
import { generateCSS } from "./generator/index.ts";
import { solve } from "./solver/index.ts";

let systemSheetPromise: Promise<CSSStyleSheet> | undefined;

/**
 * Returns a shared CSSStyleSheet containing the solved system CSS
 * with `:host` as the selector. Singleton per document — all shadow
 * roots can adopt the same sheet instance.
 */
export function getSystemStyleSheet(): Promise<CSSStyleSheet> {
  return (systemSheetPromise ??= Promise.resolve().then(() => {
    const output = solve(DEFAULT_CONFIG);
    const opts = { ...DEFAULT_CONFIG.options, selector: ":host" as const };
    const keyColors = DEFAULT_CONFIG.keyColors;
    const cssText = keyColors
      ? generateCSS(output, { ...opts, keyColors })
      : generateCSS(output, opts);
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(cssText);
    return sheet;
  }));
}

/**
 * Determine whether an element's effective `color-scheme` resolves to dark.
 *
 * - Explicit `"dark"` without `"light"` → dark.
 * - Both `"light"` and `"dark"` → consult
 *   `matchMedia("(prefers-color-scheme: dark)")`.
 * - Explicit `"light"`, `"normal"`, or empty → light (matching CSS Color 5
 *   `light-dark()`, where `normal` does not opt into dark mode).
 */
export function resolveRootIsDark(computedScheme: string, prefersDark: boolean): boolean {
  const tokens = computedScheme.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hasLight = tokens.includes("light");
  const hasDark = tokens.includes("dark");
  if (hasDark && !hasLight) return true;
  if (hasLight && hasDark) return prefersDark;
  return false;
}

/**
 * ThemeBuilder — runtime polarity flip for inverted surfaces.
 *
 * Generated CSS sets `color-scheme: dark` on inverted surfaces,
 * which is correct when the root is light. ThemeBuilder watches
 * root mode changes (and OS `prefers-color-scheme` when the root uses
 * `color-scheme: light dark`) and flips inverted elements to the
 * opposite scheme.
 */

interface ThemeBuilderOptions {
  root?: Element;
  invertedSelector?: string;
}

export function createThemeBuilder(options?: ThemeBuilderOptions): {
  destroy(): void;
} {
  const root = options?.root ?? document.documentElement;
  const selector = options?.invertedSelector ?? ".surface-spotlight";
  const darkQuery =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;

  function update(): void {
    const style = (root as HTMLElement).style.colorScheme;
    const computed = style || getComputedStyle(root).colorScheme;
    const rootIsDark = resolveRootIsDark(computed, darkQuery?.matches ?? false);

    const elements = root.querySelectorAll(selector);
    for (const el of elements) {
      // Count inverted ancestors to handle nesting
      let depth = 0;
      let parent = el.parentElement;
      while (parent && parent !== root) {
        if (parent.matches(selector)) depth++;
        parent = parent.parentElement;
      }
      // Even depth = direct child of root context → flip from root
      // Odd depth = nested inside another inverted → same as root
      const shouldFlip = depth % 2 === 0;
      const scheme = shouldFlip !== rootIsDark ? "dark" : "light";
      (el as HTMLElement).style.colorScheme = scheme;
    }
  }

  // Initial pass
  update();

  // Watch root style/class changes (mode toggle).
  // VitePress toggles `.dark` class; others set inline color-scheme.
  const styleObserver = new MutationObserver(update);
  styleObserver.observe(root, {
    attributes: true,
    attributeFilter: ["style", "class"],
  });

  // Watch subtree for dynamically added inverted elements
  const childObserver = new MutationObserver(update);
  childObserver.observe(root, { childList: true, subtree: true });

  // Watch OS color-scheme changes when root resolves via `light dark`
  const onMediaChange = () => update();
  darkQuery?.addEventListener("change", onMediaChange);

  return {
    destroy() {
      styleObserver.disconnect();
      childObserver.disconnect();
      darkQuery?.removeEventListener("change", onMediaChange);
    },
  };
}
