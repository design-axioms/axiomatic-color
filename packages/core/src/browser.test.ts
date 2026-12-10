import { describe, expect, it } from "vitest";
import { resolveRootIsDark } from "./browser.ts";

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
