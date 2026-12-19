/**
 * Lazy `@design-axioms/color/browser` ReactiveTheme controller singleton.
 *
 * Wraps the zero-solver `./theme-store` singleton so host pages can read theme
 * state eagerly and mount the full OKLCH/APCA browser solver on demand.
 */
import {
  DEFAULT_CONFIG,
  createReactiveTheme,
  parseKeyColor,
  solve,
  type ReactiveTheme,
  type SolverConfig,
  type SolverOutput,
} from "@design-axioms/color/browser";
import {
  DEFAULT_ACCENT,
  DEFAULT_BRAND,
  NEUTRAL_HEX,
  createThemeStore,
  getThemeStore,
  type AccessibilityRegime,
  type ColorSchemeChoice,
  type ThemeState,
  type ThemeStore,
  type ThemeStoreOptions,
} from "./theme-store.ts";

export {
  DEFAULT_ACCENT,
  DEFAULT_BRAND,
  NEUTRAL_HEX,
  createThemeStore,
  getThemeStore,
  type AccessibilityRegime,
  type ColorSchemeChoice,
  type ThemeState,
  type ThemeStore,
  type ThemeStoreOptions,
};

export interface ReactiveThemeController extends ThemeStore {
  readonly theme: ReactiveTheme;
  getSolvedOutput(): SolverOutput;
}

export interface ReactiveThemeControllerOptions {
  /** Base solver config to extend (defaults to `DEFAULT_CONFIG`). */
  readonly baseConfig?: SolverConfig;
  /** CSS cascade layer prefix passed to `generateCSS` (default: `"axm"`). */
  readonly layer?: boolean | string;
  /** Root selector for the adopted stylesheet (default: `":root"`). */
  readonly selector?: string;
  /** Options forwarded when initializing the underlying `ThemeStore`. */
  readonly storeOptions?: ThemeStoreOptions;
}

declare global {
  interface Window {
    __axmReactiveThemeController?: ReactiveThemeController;
  }
}

function buildLayeredConfig(
  brandHex: string,
  accentHex: string,
  options?: ReactiveThemeControllerOptions,
): SolverConfig {
  const base = options?.baseConfig ?? DEFAULT_CONFIG;
  return {
    ...base,
    options: {
      ...base.options,
      selector: options?.selector ?? ":root",
      layer: options?.layer ?? "axm",
      highContrastSimulationClass: "hc-simulate",
      forcedColorsSimulationClass: "fc-simulate",
    },
    keyColors: {
      ...base.keyColors,
      brand: brandHex,
      accent: accentHex,
    },
  };
}

export function initReactiveThemeController(
  options?: ReactiveThemeControllerOptions,
): ReactiveThemeController {
  if (window.__axmReactiveThemeController) {
    return window.__axmReactiveThemeController;
  }

  const store = getThemeStore(options?.storeOptions);
  const initial = store.getState();
  const reactive = createReactiveTheme(
    buildLayeredConfig(initial.brandHex, initial.accentHex, options),
  );
  let lastBrand = initial.brandHex;
  let lastAccent = initial.accentHex;
  let cachedOutput: SolverOutput | null = null;

  if (!document.adoptedStyleSheets.includes(reactive.sheet)) {
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, reactive.sheet];
  }

  const syncReactive = () => {
    const st = store.getState();
    let changed = false;
    if (st.brandHex !== lastBrand && parseKeyColor(st.brandHex)) {
      lastBrand = st.brandHex;
      reactive.setKeyColor("brand", st.brandHex);
      changed = true;
    }
    if (st.accentHex !== lastAccent && parseKeyColor(st.accentHex)) {
      lastAccent = st.accentHex;
      reactive.setKeyColor("accent", st.accentHex);
      changed = true;
    }
    if (changed) cachedOutput = null;
  };

  const unsubscribe = store.subscribe(syncReactive);

  const controller: ReactiveThemeController = {
    theme: reactive,
    getState: () => store.getState(),
    isDark: () => store.isDark(),
    hasCustomKeyColors: () => store.hasCustomKeyColors(),
    isModified: () => store.isModified(),
    getSolvedOutput() {
      cachedOutput ??= solve(reactive.getConfig());
      return cachedOutput;
    },
    setScheme: (scheme) => store.setScheme(scheme),
    setRegime: (regime) => store.setRegime(regime),
    setKeyColor(role, hex) {
      if (!parseKeyColor(hex)) return;
      store.setKeyColor(role, hex);
    },
    resetAll: () => store.resetAll(),
    subscribe: (listener) => store.subscribe(listener),
    dispose() {
      unsubscribe();
      if (window.__axmReactiveThemeController === controller) {
        delete window.__axmReactiveThemeController;
      }
    },
  };

  window.__axmReactiveThemeController = controller;
  return controller;
}
