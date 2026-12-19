/**
 * Zero-solver theme & contrast store.
 *
 * Syncs appearance (`system` / `light` / `dark`) with configurable storage
 * keys, root theme attribute, optional radio group, and optional trigger
 * element, while persisting `hc-simulate`, `fc-simulate`, and custom Brand /
 * Accent key colors in `sessionStorage`. Defaults preserve backward
 * compatibility with Typebook / `axioms.design`.
 *
 * Intentionally imports zero `@design-axioms/color` solver code so host pages
 * can read/subscribe to theme state without eagerly bundling the OKLCH/APCA
 * browser solver.
 */

export type ColorSchemeChoice = "system" | "light" | "dark";
export type AccessibilityRegime = "default" | "hc" | "forced";

export interface ThemeState {
  scheme: ColorSchemeChoice;
  regime: AccessibilityRegime;
  brandHex: string;
  accentHex: string;
}

export interface ThemeStoreOptions {
  /** `localStorage` key for persisting `"light" | "dark"` scheme (default: `"reader-theme"`). */
  readonly storageKey?: string;
  /** `sessionStorage` key for persisting regime & custom key colors (default: `"axm-holistic-theme-v1"`). */
  readonly sessionKey?: string;
  /** Attribute name written on `root` for explicit `"light" | "dark"` mode (default: `"data-theme"`). */
  readonly themeAttribute?: string;
  /** Radio `<input name="...">` group synced with `scheme`, or `null` to disable (default: `"reader-theme"`). */
  readonly radioInputName?: string | null;
  /** CSS selector for trigger button whose `aria-label`/`title` reflects `scheme`, or `null` to disable (default: `".theme-trigger"`). */
  readonly triggerSelector?: string | null;
  /** Default brand hex color (default: `DEFAULT_BRAND`). */
  readonly defaultBrand?: string;
  /** Default accent hex color (default: `DEFAULT_ACCENT`). */
  readonly defaultAccent?: string;
  /** Root element receiving theme attributes and simulation classes (default: `document.documentElement`). */
  readonly root?: HTMLElement;
}

export const DEFAULT_BRAND = "#6e56cf";
export const DEFAULT_ACCENT = "#0891b2";
export const NEUTRAL_HEX = "#808080";

const DEFAULT_SESSION_KEY = "axm-holistic-theme-v1";
const DEFAULT_STORAGE_KEY = "reader-theme";
const DEFAULT_THEME_ATTRIBUTE = "data-theme";
const DEFAULT_RADIO_INPUT_NAME = "reader-theme";
const DEFAULT_TRIGGER_SELECTOR = ".theme-trigger";
const HEX_RE = /^#[0-9a-f]{6}$/i;

const SCHEME_LABELS: Record<ColorSchemeChoice, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

interface ResolvedThemeStoreOptions {
  readonly storageKey: string;
  readonly sessionKey: string;
  readonly themeAttribute: string;
  readonly radioInputName: string | null;
  readonly triggerSelector: string | null;
  readonly defaultBrand: string;
  readonly defaultAccent: string;
  readonly root: HTMLElement;
}

function resolveOptions(options?: ThemeStoreOptions): ResolvedThemeStoreOptions {
  return {
    storageKey: options?.storageKey ?? DEFAULT_STORAGE_KEY,
    sessionKey: options?.sessionKey ?? DEFAULT_SESSION_KEY,
    themeAttribute: options?.themeAttribute ?? DEFAULT_THEME_ATTRIBUTE,
    radioInputName:
      options?.radioInputName === undefined ? DEFAULT_RADIO_INPUT_NAME : options.radioInputName,
    triggerSelector:
      options?.triggerSelector === undefined ? DEFAULT_TRIGGER_SELECTOR : options.triggerSelector,
    defaultBrand: options?.defaultBrand ?? DEFAULT_BRAND,
    defaultAccent: options?.defaultAccent ?? DEFAULT_ACCENT,
    root: options?.root ?? document.documentElement,
  };
}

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

declare global {
  interface Window {
    __axmSiteThemeStore?: ThemeStore;
  }
}

function readStoredScheme(opts: ResolvedThemeStoreOptions): ColorSchemeChoice {
  try {
    const raw = localStorage.getItem(opts.storageKey);
    if (raw === "light" || raw === "dark") return raw;
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  const attr = opts.root.getAttribute(opts.themeAttribute);
  if (attr === "light" || attr === "dark") return attr;
  return "system";
}

function writeStoredScheme(scheme: ColorSchemeChoice, opts: ResolvedThemeStoreOptions): void {
  try {
    if (scheme === "system") localStorage.removeItem(opts.storageKey);
    else localStorage.setItem(opts.storageKey, scheme);
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  if (scheme === "system") opts.root.removeAttribute(opts.themeAttribute);
  else opts.root.setAttribute(opts.themeAttribute, scheme);

  if (opts.radioInputName !== null) {
    const radioValue = scheme === "system" ? "os" : scheme;
    for (const radio of document.querySelectorAll<HTMLInputElement>("input[type='radio']")) {
      if (radio.name === opts.radioInputName) {
        radio.checked = radio.value === radioValue;
      }
    }
  }
  if (opts.triggerSelector !== null) {
    const trigger = document.querySelector<HTMLElement>(opts.triggerSelector);
    if (trigger) {
      const label = `Theme: ${SCHEME_LABELS[scheme]}`;
      trigger.setAttribute("aria-label", label);
      trigger.title = label;
    }
  }
}

function loadSessionState(opts: ResolvedThemeStoreOptions): ThemeState {
  const scheme = readStoredScheme(opts);
  const fallback: ThemeState = {
    scheme,
    regime: "default",
    brandHex: opts.defaultBrand,
    accentHex: opts.defaultAccent,
  };
  try {
    const raw = sessionStorage.getItem(opts.sessionKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ThemeState>;
    const regime: AccessibilityRegime =
      parsed.regime === "hc" || parsed.regime === "forced" || parsed.regime === "default"
        ? parsed.regime
        : "default";
    const brandHex =
      typeof parsed.brandHex === "string" && HEX_RE.test(parsed.brandHex)
        ? parsed.brandHex.toLowerCase()
        : opts.defaultBrand;
    const accentHex =
      typeof parsed.accentHex === "string" && HEX_RE.test(parsed.accentHex)
        ? parsed.accentHex.toLowerCase()
        : opts.defaultAccent;
    return { scheme, regime, brandHex, accentHex };
  } catch {
    return fallback;
  }
}

function saveSessionState(state: ThemeState, opts: ResolvedThemeStoreOptions): void {
  try {
    sessionStorage.setItem(
      opts.sessionKey,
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

/** Creates an independent `ThemeStore` configured with `options`. */
export function createThemeStore(options?: ThemeStoreOptions): ThemeStore {
  const opts = resolveOptions(options);
  const state = loadSessionState(opts);
  const listeners = new Set<() => void>();
  const disposables: Array<() => void> = [];

  function applyDocumentState(): void {
    opts.root.classList.toggle("hc-simulate", state.regime === "hc");
    opts.root.classList.toggle("fc-simulate", state.regime === "forced");
    opts.root.dataset.themeRegime = state.regime;
  }

  function emit(): void {
    saveSessionState(state, opts);
    applyDocumentState();
    for (const fn of listeners) fn();
  }

  function syncFromStoredScheme(): void {
    const next = readStoredScheme(opts);
    if (state.scheme !== next) {
      state.scheme = next;
      emit();
    }
  }

  if (opts.radioInputName !== null) {
    const radioName = opts.radioInputName;
    const onRadioChange = (event: Event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.name === radioName && target.checked) {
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
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key === opts.storageKey) syncFromStoredScheme();
  };
  window.addEventListener("storage", onStorage);
  disposables.push(() => window.removeEventListener("storage", onStorage));

  const onPageShow = () => {
    syncFromStoredScheme();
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
      state.brandHex.toLowerCase() !== opts.defaultBrand.toLowerCase() ||
      state.accentHex.toLowerCase() !== opts.defaultAccent.toLowerCase(),
    isModified: () =>
      state.scheme !== "system" ||
      state.regime !== "default" ||
      state.brandHex.toLowerCase() !== opts.defaultBrand.toLowerCase() ||
      state.accentHex.toLowerCase() !== opts.defaultAccent.toLowerCase(),
    setScheme(scheme) {
      if (state.scheme === scheme) return;
      state.scheme = scheme;
      writeStoredScheme(scheme, opts);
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
      state.brandHex = opts.defaultBrand;
      state.accentHex = opts.defaultAccent;
      writeStoredScheme("system", opts);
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
  return store;
}

/** Returns (or initializes on first call) the document's singleton `ThemeStore`. */
export function getThemeStore(options?: ThemeStoreOptions): ThemeStore {
  if (window.__axmSiteThemeStore) return window.__axmSiteThemeStore;
  const store = createThemeStore(options);
  window.__axmSiteThemeStore = store;
  return store;
}
