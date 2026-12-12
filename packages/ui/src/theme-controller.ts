/**
 * Shared theme & contrast store + lazy `@design-axioms/color/browser`
 * ReactiveTheme controller singleton.
 *
 * Syncs appearance (`system` / `light` / `dark`) with Typebook's
 * `localStorage["reader-theme"]`, `document.documentElement.dataset.theme`, and
 * `input[name="reader-theme"]` radios, while persisting `hc-simulate`,
 * `fc-simulate`, and custom Brand / Accent key colors in `sessionStorage`.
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

export type ColorSchemeChoice = "system" | "light" | "dark";
export type AccessibilityRegime = "default" | "hc" | "forced";

export interface ThemeState {
  scheme: ColorSchemeChoice;
  regime: AccessibilityRegime;
  brandHex: string;
  accentHex: string;
}

export const DEFAULT_BRAND = DEFAULT_CONFIG.keyColors?.brand ?? "#6e56cf";
export const DEFAULT_ACCENT = DEFAULT_CONFIG.keyColors?.accent ?? "#0891b2";
export const NEUTRAL_HEX = "#808080";

const SESSION_KEY = "axm-holistic-theme-v1";
const READER_THEME_KEY = "reader-theme";
const HEX_RE = /^#[0-9a-f]{6}$/i;

const SCHEME_LABELS: Record<ColorSchemeChoice, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

export interface ThemeStore {
  getState(): Readonly<ThemeState>;
  isDark(): boolean;
  hasCustomKeyColors(): boolean;
  isModified(): boolean;
  setScheme(scheme: ColorSchemeChoice): void;
  setRegime(regime: AccessibilityRegime): void;
  setKeyColor(role: "brand" | "accent", hex: string): void;
  resetAll(): void;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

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
}

declare global {
  interface Window {
    __axmSiteThemeStore?: ThemeStore;
    __axmReactiveThemeController?: ReactiveThemeController;
  }
}

function readReaderScheme(): ColorSchemeChoice {
  try {
    const raw = localStorage.getItem(READER_THEME_KEY);
    if (raw === "light" || raw === "dark") return raw;
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return "system";
}

function writeReaderScheme(scheme: ColorSchemeChoice): void {
  try {
    if (scheme === "system") localStorage.removeItem(READER_THEME_KEY);
    else localStorage.setItem(READER_THEME_KEY, scheme);
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  const root = document.documentElement;
  if (scheme === "system") delete root.dataset.theme;
  else root.dataset.theme = scheme;

  const radioValue = scheme === "system" ? "os" : scheme;
  for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="reader-theme"]')) {
    radio.checked = radio.value === radioValue;
  }
  const trigger = document.querySelector<HTMLElement>(".theme-trigger");
  if (trigger) {
    const label = `Theme: ${SCHEME_LABELS[scheme]}`;
    trigger.setAttribute("aria-label", label);
    trigger.title = label;
  }
}

function loadSessionState(): ThemeState {
  const scheme = readReaderScheme();
  const fallback: ThemeState = {
    scheme,
    regime: "default",
    brandHex: DEFAULT_BRAND,
    accentHex: DEFAULT_ACCENT,
  };
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ThemeState>;
    const regime: AccessibilityRegime =
      parsed.regime === "hc" || parsed.regime === "forced" || parsed.regime === "default"
        ? parsed.regime
        : "default";
    const brandHex =
      typeof parsed.brandHex === "string" && HEX_RE.test(parsed.brandHex)
        ? parsed.brandHex.toLowerCase()
        : DEFAULT_BRAND;
    const accentHex =
      typeof parsed.accentHex === "string" && HEX_RE.test(parsed.accentHex)
        ? parsed.accentHex.toLowerCase()
        : DEFAULT_ACCENT;
    return { scheme, regime, brandHex, accentHex };
  } catch {
    return fallback;
  }
}

function saveSessionState(state: ThemeState): void {
  try {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        regime: state.regime,
        brandHex: state.brandHex,
        accentHex: state.accentHex,
      }),
    );
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}

function isEffectiveDark(scheme: ColorSchemeChoice): boolean {
  if (scheme === "dark") return true;
  if (scheme === "light") return false;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

export function getThemeStore(): ThemeStore {
  if (window.__axmSiteThemeStore) return window.__axmSiteThemeStore;

  const state = loadSessionState();
  const listeners = new Set<() => void>();
  const disposables: Array<() => void> = [];

  function applyDocumentState(): void {
    const root = document.documentElement;
    root.classList.toggle("hc-simulate", state.regime === "hc");
    root.classList.toggle("fc-simulate", state.regime === "forced");
    root.dataset.themeRegime = state.regime;
  }

  function emit(): void {
    saveSessionState(state);
    applyDocumentState();
    for (const fn of listeners) fn();
  }

  function syncFromReaderTheme(): void {
    const next = readReaderScheme();
    if (state.scheme !== next) {
      state.scheme = next;
      emit();
    }
  }

  const onRadioChange = (event: Event) => {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.name === "reader-theme" && target.checked) {
      const next: ColorSchemeChoice =
        target.value === "light" || target.value === "dark" ? target.value : "system";
      if (state.scheme !== next) {
        state.scheme = next;
        emit();
      }
    }
  };
  document.addEventListener("change", onRadioChange);
  disposables.push(() => document.removeEventListener("change", onRadioChange));

  const onStorage = (event: StorageEvent) => {
    if (event.key === READER_THEME_KEY) syncFromReaderTheme();
  };
  window.addEventListener("storage", onStorage);
  disposables.push(() => window.removeEventListener("storage", onStorage));

  const onPageShow = () => {
    syncFromReaderTheme();
    applyDocumentState();
    for (const fn of listeners) fn();
  };
  window.addEventListener("pageshow", onPageShow);
  disposables.push(() => window.removeEventListener("pageshow", onPageShow));

  const mql = window.matchMedia?.("(prefers-color-scheme: dark)");
  if (mql) {
    const onMedia = () => {
      if (state.scheme === "system") {
        for (const fn of listeners) fn();
      }
    };
    mql.addEventListener("change", onMedia);
    disposables.push(() => mql.removeEventListener("change", onMedia));
  }

  const store: ThemeStore = {
    getState: () => ({ ...state }),
    isDark: () => isEffectiveDark(state.scheme),
    hasCustomKeyColors: () =>
      state.brandHex.toLowerCase() !== DEFAULT_BRAND.toLowerCase() ||
      state.accentHex.toLowerCase() !== DEFAULT_ACCENT.toLowerCase(),
    isModified: () =>
      state.scheme !== "system" ||
      state.regime !== "default" ||
      state.brandHex.toLowerCase() !== DEFAULT_BRAND.toLowerCase() ||
      state.accentHex.toLowerCase() !== DEFAULT_ACCENT.toLowerCase(),
    setScheme(scheme) {
      if (state.scheme === scheme) return;
      state.scheme = scheme;
      writeReaderScheme(scheme);
      emit();
    },
    setRegime(regime) {
      if (state.regime === regime) return;
      state.regime = regime;
      emit();
    },
    setKeyColor(role, hex) {
      if (!HEX_RE.test(hex)) return;
      const normalized = hex.toLowerCase();
      if (role === "brand") {
        if (state.brandHex === normalized) return;
        state.brandHex = normalized;
      } else {
        if (state.accentHex === normalized) return;
        state.accentHex = normalized;
      }
      emit();
    },
    resetAll() {
      state.scheme = "system";
      state.regime = "default";
      state.brandHex = DEFAULT_BRAND;
      state.accentHex = DEFAULT_ACCENT;
      writeReaderScheme("system");
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      for (const fn of disposables) fn();
      disposables.length = 0;
      listeners.clear();
      if (window.__axmSiteThemeStore === store) {
        delete window.__axmSiteThemeStore;
      }
    },
  };

  applyDocumentState();
  window.__axmSiteThemeStore = store;
  return store;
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

  const store = getThemeStore();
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
