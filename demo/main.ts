import "@fontsource/geist-sans/400.css";
import "@fontsource/geist-sans/500.css";
import "@fontsource/geist-sans/600.css";
import "@fontsource/geist-sans/700.css";
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/500.css";
import "@fontsource/geist-mono/600.css";
import "@design-axioms/color/slider.css";
import {
  solve,
  DEFAULT_CONFIG,
  generateCSS,
  createThemeBuilder,
} from "@design-axioms/color/browser";

// Solve and inject system CSS
const output = solve(DEFAULT_CONFIG);
const css = generateCSS(output, DEFAULT_CONFIG.options);

const style = document.createElement("style");
style.textContent = css;
document.head.append(style);

// ThemeBuilder handles polarity flips for spotlight
createThemeBuilder();

// Mode toggle
let dark = false;
const btn = document.querySelector("#mode-toggle")!;
btn.addEventListener("click", () => {
  dark = !dark;
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  btn.textContent = dark ? "☀ Light Mode" : "● Dark Mode";
});

// Atmosphere sliders (native light-DOM <input type="range" class="axm-color-slider">)
const hueSlider = document.querySelector<HTMLInputElement>("#hue-slider")!;
const chromaSlider = document.querySelector<HTMLInputElement>("#chroma-slider")!;
const hueVal = document.querySelector("#hue-val")!;
const chromaVal = document.querySelector("#chroma-val")!;

function applyAtmosphere(h: number, c: number): void {
  const surfaces = document.querySelectorAll<HTMLElement>('[class*="surface-"]');
  for (const el of surfaces) {
    el.style.setProperty("--axm-hue", String(h));
    el.style.setProperty("--axm-chroma", String(c));
  }
  hueVal.textContent = String(Math.round(h));
  chromaVal.textContent = c.toFixed(2);

  // Sync CSS custom properties so slider tracks and thumbs update
  hueSlider.style.setProperty("--hue", String(h));
  hueSlider.style.setProperty("--chroma", String(c));
  chromaSlider.style.setProperty("--hue", String(h));
  chromaSlider.style.setProperty("--chroma", String(c));
}

hueSlider.addEventListener("input", () => {
  applyAtmosphere(parseFloat(hueSlider.value), parseFloat(chromaSlider.value));
});
chromaSlider.addEventListener("input", () => {
  applyAtmosphere(parseFloat(hueSlider.value), parseFloat(chromaSlider.value));
});

// Initialize
applyAtmosphere(288, 0.17);
