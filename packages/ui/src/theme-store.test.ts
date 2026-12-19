import { describe, expect, it } from "vitest";
import { createThemeStore, DEFAULT_ACCENT, DEFAULT_BRAND } from "./theme-store.ts";

function installDomEnv() {
  const local = new Map<string, string>();
  const session = new Map<string, string>();
  const attrs = new Map<string, string>();
  const classes = new Set<string>();
  const dataset: Record<string, string> = {};
  const triggerAttrs = new Map<string, string>();
  const fakeTrigger = {
    title: "",
    setAttribute(k: string, v: string) {
      triggerAttrs.set(k, v);
    },
  };
  const root = {
    dataset,
    classList: {
      toggle(cls: string, force?: boolean) {
        if (force) classes.add(cls);
        else classes.delete(cls);
      },
      has: (cls: string) => classes.has(cls),
    },
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => {
      attrs.set(k, v);
    },
    removeAttribute: (k: string) => {
      attrs.delete(k);
    },
  };

  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    localStorage: globalThis.localStorage,
    sessionStorage: globalThis.sessionStorage,
  };

  const makeStorage = (map: Map<string, string>) => ({
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  });

  (globalThis as { localStorage: unknown }).localStorage = makeStorage(local);
  (globalThis as { sessionStorage: unknown }).sessionStorage = makeStorage(session);
  (globalThis as { window: unknown }).window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  };
  (globalThis as { document: unknown }).document = {
    documentElement: root,
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelectorAll: () => [],
    querySelector: (sel: string) =>
      sel === ".theme-trigger" || sel === ".my-btn" ? fakeTrigger : null,
  };

  return {
    local,
    session,
    attrs,
    classes,
    triggerAttrs,
    fakeTrigger,
    restore() {
      Object.assign(globalThis, prev);
    },
  };
}

describe("createThemeStore", () => {
  it("supports custom storage keys, theme attribute, and trigger selector without Typebook defaults", () => {
    const env = installDomEnv();
    try {
      const store = createThemeStore({
        storageKey: "my-app-theme",
        sessionKey: "my-app-session",
        themeAttribute: "data-app-scheme",
        radioInputName: null,
        triggerSelector: ".my-btn",
        defaultBrand: "#112233",
        defaultAccent: "#445566",
      });

      expect(store.getState()).toEqual({
        scheme: "system",
        regime: "default",
        brandHex: "#112233",
        accentHex: "#445566",
      });
      expect(store.isModified()).toBe(false);

      store.setScheme("dark");
      expect(env.local.get("my-app-theme")).toBe("dark");
      expect(env.local.has("reader-theme")).toBe(false);
      expect(env.attrs.get("data-app-scheme")).toBe("dark");
      expect(env.attrs.has("data-theme")).toBe(false);
      expect(env.triggerAttrs.get("aria-label")).toBe("Theme: Dark");

      store.setRegime("forced");
      expect(env.classes.has("fc-simulate")).toBe(true);
      expect(env.session.has("my-app-session")).toBe(true);

      store.resetAll();
      expect(env.local.has("my-app-theme")).toBe(false);
      expect(env.attrs.has("data-app-scheme")).toBe(false);
      expect(store.isModified()).toBe(false);
      store.dispose();
    } finally {
      env.restore();
    }
  });

  it("preserves backward-compatible Typebook defaults when called with no options", () => {
    const env = installDomEnv();
    try {
      const store = createThemeStore();
      expect(store.getState().brandHex).toBe(DEFAULT_BRAND);
      expect(store.getState().accentHex).toBe(DEFAULT_ACCENT);

      store.setScheme("light");
      expect(env.local.get("reader-theme")).toBe("light");
      expect(env.attrs.get("data-theme")).toBe("light");
      expect(env.triggerAttrs.get("aria-label")).toBe("Theme: Light");
      store.dispose();
    } finally {
      env.restore();
    }
  });
});
