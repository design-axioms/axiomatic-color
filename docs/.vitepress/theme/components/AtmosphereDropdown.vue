<script setup lang="ts">
import { computed, onMounted, reactive, ref, useId, watch } from "vue";
import { useBrandColor, useAccentColor } from "../composables/useKeyColor";
import { useDarkMode } from "../composables/useDarkMode";
import { useReactiveTheme } from "../composables/useReactiveTheme";
import { useKeyColors } from "../composables/useKeyColors";
import DarkToggle from "./DarkToggle.vue";
import HcToggle from "./HcToggle.vue";

const brand = useBrandColor();
const accent = useAccentColor();
const { isDark } = useDarkMode();
const { theme } = useReactiveTheme();
const keyColors = useKeyColors();

// Async-loaded core functions
const formatFn = ref<((l: number, c: number, h: number) => string) | null>(null);
const parseFn = ref<((color: string) => { hue: number; chroma: number } | null) | null>(null);
const displayableFn = ref<
  ((color: { mode: string; l: number; c: number; h: number }) => boolean) | null
>(null);

onMounted(async () => {
  const [coreMod, culoriMod] = await Promise.all([
    import("@design-axioms/color"),
    import("culori"),
  ]);
  formatFn.value = coreMod.formatOklchHex;
  parseFn.value = coreMod.parseKeyColor;
  displayableFn.value = culoriMod.displayable;

  const parsedBrand = coreMod.parseKeyColor(DEFAULT_BRAND);
  if (parsedBrand) {
    defaultBrandParsed.value = parsedBrand;
    brandAnchorChroma.value = parsedBrand.chroma;
  }
  const parsedAccent = coreMod.parseKeyColor(DEFAULT_ACCENT);
  if (parsedAccent) {
    defaultAccentParsed.value = parsedAccent;
    accentAnchorChroma.value = parsedAccent.chroma;
  }
});

// Max in-gamut chroma for a given hue at L=0.6 (binary search)
function maxChroma(hue: number): number {
  if (!displayableFn.value) return 0.4;
  const check = displayableFn.value;
  let lo = 0,
    hi = 0.4;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (check({ mode: "oklch", l: 0.6, c: mid, h: hue })) lo = mid;
    else hi = mid;
  }
  return lo;
}

const brandMaxChroma = computed(() => maxChroma(brand.hue.value));
const accentMaxChroma = computed(() => maxChroma(accent.hue.value));

// Per-row display hex
const brandHex = computed(
  () => formatFn.value?.(0.6, brand.chroma.value, brand.hue.value) ?? "#000000",
);
const accentHex = computed(
  () => formatFn.value?.(0.6, accent.chroma.value, accent.hue.value) ?? "#000000",
);

// Per-row editing state
const brandEdit = reactive({ editing: false, text: "", invalid: false });
const accentEdit = reactive({ editing: false, text: "", invalid: false });

watch(brandHex, (hex) => {
  if (!brandEdit.editing) brandEdit.text = hex;
});
watch(accentHex, (hex) => {
  if (!accentEdit.editing) accentEdit.text = hex;
});

function tryParseRow(row: "brand" | "accent", text: string) {
  const edit = row === "brand" ? brandEdit : accentEdit;
  if (!parseFn.value) return;
  const result = parseFn.value(text);
  if (result) {
    edit.invalid = false;
    if (row === "brand") brandAnchorChroma.value = result.chroma;
    else accentAnchorChroma.value = result.chroma;
    theme.value?.setKeyColor(row, text);
  } else {
    edit.invalid = true;
  }
}

function commitRow(row: "brand" | "accent") {
  const edit = row === "brand" ? brandEdit : accentEdit;
  const hex = row === "brand" ? brandHex.value : accentHex.value;
  edit.editing = false;
  edit.invalid = false;
  edit.text = hex;
}

// Semantic presets only (not brand/accent — those are the editable channels)
const SEMANTIC_KEYS = ["success", "warning", "error"] as const;
const semanticPresets = computed(() =>
  SEMANTIC_KEYS.map((name) => [name, keyColors.value[name]] as const).filter(([, kc]) => kc),
);

function isPresetActive(row: "brand" | "accent", kc: { hue: number; chroma: number }) {
  const h = row === "brand" ? brand.hue.value : accent.hue.value;
  const c = row === "brand" ? brand.chroma.value : accent.chroma.value;
  return Math.abs(h - kc.hue) < 2 && Math.abs(c - kc.chroma) < 0.01;
}

// Default colors and parsed values (updated from parseKeyColor on mount)
const DEFAULT_BRAND = "#6e56cf";
const DEFAULT_ACCENT = "#0891b2";
const defaultBrandParsed = ref({ hue: 288.0332, chroma: 0.179 });
const defaultAccentParsed = ref({ hue: 221.7231, chroma: 0.1109 });

// Anchor chroma: the chroma of the last explicit selection (preset, hex, reset).
// Slider drags don't update this — it's the "snap back" target.
const brandAnchorChroma = ref(defaultBrandParsed.value.chroma);
const accentAnchorChroma = ref(defaultAccentParsed.value.chroma);

function selectPreset(row: "brand" | "accent", kc: { hue: number; chroma: number; hex: string }) {
  if (row === "brand") brandAnchorChroma.value = kc.chroma;
  else accentAnchorChroma.value = kc.chroma;
  theme.value?.setKeyColor(row, kc.hex);
}

function applyNone(row: "brand" | "accent") {
  if (row === "brand") brandAnchorChroma.value = 0;
  else accentAnchorChroma.value = 0;
  theme.value?.setKeyColor(row, "#808080");
}

function resetToDefault(row: "brand" | "accent") {
  const def = row === "brand" ? defaultBrandParsed.value : defaultAccentParsed.value;
  if (row === "brand") brandAnchorChroma.value = def.chroma;
  else accentAnchorChroma.value = def.chroma;
  theme.value?.setKeyColor(row, row === "brand" ? DEFAULT_BRAND : DEFAULT_ACCENT);
}

function isModified(row: "brand" | "accent") {
  const h = row === "brand" ? brand.hue.value : accent.hue.value;
  const c = row === "brand" ? brand.chroma.value : accent.chroma.value;
  const def = row === "brand" ? defaultBrandParsed.value : defaultAccentParsed.value;
  return Math.abs(h - def.hue) > 1 || Math.abs(c - def.chroma) > 0.005;
}

const semanticHueListId = useId();

// Hue landmarks: semantic colors only (not brand/accent)
const semanticLandmarks = computed(() => {
  const entries = SEMANTIC_KEYS.map((name) => [name, keyColors.value[name]] as const).filter(
    ([, kc]) => kc,
  );
  return entries.map(([name, kc]) => ({
    value: kc.hue,
    color: `oklch(0.6 ${kc.chroma} ${kc.hue})`,
    name,
  }));
});

// Slider event handlers — call setHue/setChroma directly (no watches)
function onHueInput(row: "brand" | "accent", e: Event) {
  const channel = row === "brand" ? brand : accent;
  channel.setHue(parseFloat((e.target as HTMLInputElement).value));
}

function onChromaInput(row: "brand" | "accent", e: Event) {
  const channel = row === "brand" ? brand : accent;
  channel.setChroma(parseFloat((e.target as HTMLInputElement).value));
}

// Split circle indicator
const indicatorStyle = computed(() => {
  const bh = brand.hue.value;
  const bc = brand.chroma.value;
  const ah = accent.hue.value;
  const ac = accent.chroma.value;
  const brandBg = bc > 0 ? `oklch(0.6 ${bc} ${bh})` : "var(--vp-c-text-3)";
  const accentBg = ac > 0 ? `oklch(0.6 ${ac} ${ah})` : "var(--vp-c-text-3)";
  return {
    background: `linear-gradient(135deg, ${brandBg} 50%, ${accentBg} 50%)`,
  };
});
</script>

<template>
  <div class="atmosphere-dropdown">
    <button
      class="atmosphere-btn"
      popovertarget="atmosphere-popover"
      aria-label="Theme controls"
      title="Theme controls (Brand, Accent, Dark mode, High contrast)"
    >
      <span class="atmosphere-indicator" :style="indicatorStyle" aria-hidden="true" />
      <span class="atmosphere-btn-label">Theme</span>
    </button>
    <div id="atmosphere-popover" popover class="atmosphere-popover">
      <!-- Brand panel -->
      <details class="panel" name="colors" open>
        <summary class="panel-header">
          <span class="panel-label">Brand</span>
          <span
            class="panel-dot"
            :style="{
              background:
                brand.chroma.value > 0
                  ? `oklch(0.6 ${brand.chroma.value} ${brand.hue.value})`
                  : 'var(--vp-c-text-3)',
            }"
          />
          <input
            class="color-input"
            :class="{ invalid: brandEdit.invalid }"
            :value="brandEdit.editing ? brandEdit.text : brandHex"
            @focus="brandEdit.editing = true"
            @blur="commitRow('brand')"
            @input="
              brandEdit.text = ($event.target as HTMLInputElement).value;
              tryParseRow('brand', ($event.target as HTMLInputElement).value);
            "
            @keydown.enter="($event.target as HTMLInputElement).blur()"
            spellcheck="false"
            @click.stop
          />
        </summary>
        <div class="panel-body">
          <div class="slider-pair">
            <div class="slider-row">
              <span class="slider-wrap">
                <input
                  class="axm-color-slider"
                  type="range"
                  data-channel="hue"
                  aria-label="Brand hue"
                  min="0"
                  max="360"
                  step="1"
                  :value="brand.hue.value"
                  :list="semanticHueListId"
                  :style="{
                    '--hue': String(brand.hue.value),
                    '--chroma': String(brand.chroma.value),
                  }"
                  @input="onHueInput('brand', $event)"
                />
                <span
                  v-for="item in semanticLandmarks"
                  :key="item.name"
                  class="slider-landmark"
                  aria-hidden="true"
                  :style="{
                    left: `calc(0.5rem + ${item.value / 360} * (100% - 1rem))`,
                    background: item.color,
                  }"
                />
              </span>
              <span class="slider-value">{{ Math.round(brand.hue.value) }}°</span>
            </div>
            <div class="slider-row">
              <span class="slider-wrap">
                <input
                  class="axm-color-slider"
                  type="range"
                  data-channel="chroma"
                  aria-label="Brand chroma"
                  min="0"
                  :max="brandMaxChroma"
                  step="0.005"
                  :value="brand.chroma.value"
                  :style="{
                    '--hue': String(brand.hue.value),
                    '--chroma': String(brand.chroma.value),
                  }"
                  @input="onChromaInput('brand', $event)"
                />
                <span
                  v-if="brandAnchorChroma < brandMaxChroma"
                  class="slider-landmark"
                  aria-hidden="true"
                  :style="{
                    left: `calc(0.5rem + ${brandAnchorChroma / brandMaxChroma} * (100% - 1rem))`,
                    background: `oklch(0.6 ${brandAnchorChroma} ${brand.hue.value})`,
                  }"
                />
              </span>
              <span class="slider-value">{{ brand.chroma.value.toFixed(2) }}</span>
            </div>
          </div>
          <div class="panel-presets">
            <button
              class="preset-btn"
              :class="{ active: brand.chroma.value === 0 }"
              @click="applyNone('brand')"
            >
              <span class="preset-dot" style="background: var(--vp-c-text-3)" />
              <span class="preset-name">none</span>
            </button>
            <button
              v-for="[name, kc] in semanticPresets"
              :key="name"
              class="preset-btn"
              :class="{ active: isPresetActive('brand', kc) }"
              @click="selectPreset('brand', kc)"
            >
              <span
                class="preset-dot"
                :style="{ background: `oklch(0.6 ${kc.chroma} ${kc.hue})` }"
              />
              <span class="preset-name">{{ name }}</span>
            </button>
            <button
              class="reset-btn"
              :class="{ visible: isModified('brand') }"
              @click="resetToDefault('brand')"
              title="Reset to default"
            >
              ↺
            </button>
          </div>
        </div>
      </details>
      <!-- Accent panel -->
      <details class="panel" name="colors">
        <summary class="panel-header">
          <span class="panel-label">Accent</span>
          <span
            class="panel-dot"
            :style="{
              background:
                accent.chroma.value > 0
                  ? `oklch(0.6 ${accent.chroma.value} ${accent.hue.value})`
                  : 'var(--vp-c-text-3)',
            }"
          />
          <input
            class="color-input"
            :class="{ invalid: accentEdit.invalid }"
            :value="accentEdit.editing ? accentEdit.text : accentHex"
            @focus="accentEdit.editing = true"
            @blur="commitRow('accent')"
            @input="
              accentEdit.text = ($event.target as HTMLInputElement).value;
              tryParseRow('accent', ($event.target as HTMLInputElement).value);
            "
            @keydown.enter="($event.target as HTMLInputElement).blur()"
            spellcheck="false"
            @click.stop
          />
        </summary>
        <div class="panel-body">
          <div class="slider-pair">
            <div class="slider-row">
              <span class="slider-wrap">
                <input
                  class="axm-color-slider"
                  type="range"
                  data-channel="hue"
                  aria-label="Accent hue"
                  min="0"
                  max="360"
                  step="1"
                  :value="accent.hue.value"
                  :list="semanticHueListId"
                  :style="{
                    '--hue': String(accent.hue.value),
                    '--chroma': String(accent.chroma.value),
                  }"
                  @input="onHueInput('accent', $event)"
                />
                <span
                  v-for="item in semanticLandmarks"
                  :key="item.name"
                  class="slider-landmark"
                  aria-hidden="true"
                  :style="{
                    left: `calc(0.5rem + ${item.value / 360} * (100% - 1rem))`,
                    background: item.color,
                  }"
                />
              </span>
              <span class="slider-value">{{ Math.round(accent.hue.value) }}°</span>
            </div>
            <div class="slider-row">
              <span class="slider-wrap">
                <input
                  class="axm-color-slider"
                  type="range"
                  data-channel="chroma"
                  aria-label="Accent chroma"
                  min="0"
                  :max="accentMaxChroma"
                  step="0.005"
                  :value="accent.chroma.value"
                  :style="{
                    '--hue': String(accent.hue.value),
                    '--chroma': String(accent.chroma.value),
                  }"
                  @input="onChromaInput('accent', $event)"
                />
                <span
                  v-if="accentAnchorChroma < accentMaxChroma"
                  class="slider-landmark"
                  aria-hidden="true"
                  :style="{
                    left: `calc(0.5rem + ${accentAnchorChroma / accentMaxChroma} * (100% - 1rem))`,
                    background: `oklch(0.6 ${accentAnchorChroma} ${accent.hue.value})`,
                  }"
                />
              </span>
              <span class="slider-value">{{ accent.chroma.value.toFixed(2) }}</span>
            </div>
          </div>
          <div class="panel-presets">
            <button
              class="preset-btn"
              :class="{ active: accent.chroma.value === 0 }"
              @click="applyNone('accent')"
            >
              <span class="preset-dot" style="background: var(--vp-c-text-3)" />
              <span class="preset-name">none</span>
            </button>
            <button
              v-for="[name, kc] in semanticPresets"
              :key="name"
              class="preset-btn"
              :class="{ active: isPresetActive('accent', kc) }"
              @click="selectPreset('accent', kc)"
            >
              <span
                class="preset-dot"
                :style="{ background: `oklch(0.6 ${kc.chroma} ${kc.hue})` }"
              />
              <span class="preset-name">{{ name }}</span>
            </button>
            <button
              class="reset-btn"
              :class="{ visible: isModified('accent') }"
              @click="resetToDefault('accent')"
              title="Reset to default"
            >
              ↺
            </button>
          </div>
        </div>
      </details>
      <!-- Mode controls: viewing context that affects every surface -->
      <div class="mode-row">
        <HcToggle />
        <DarkToggle :model-value="isDark" @update:model-value="isDark = $event" />
      </div>
      <datalist :id="semanticHueListId">
        <option
          v-for="item in semanticLandmarks"
          :key="item.name"
          :value="Math.round(item.value)"
          :label="item.name"
        />
      </datalist>
    </div>
  </div>
</template>

<style scoped>
.atmosphere-dropdown {
  display: flex;
  align-items: center;
}

.atmosphere-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 999px;
  cursor: pointer;
  padding: 0.25rem 0.65rem 0.25rem 0.35rem;
  margin-left: 0.5rem;
  color: var(--vp-c-text-1);
  font-family: var(--vp-font-family-base);
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  transition:
    border-color 0.15s,
    background 0.15s;
}

.atmosphere-btn:hover {
  border-color: var(--vp-c-border);
  background: var(--vp-c-bg-mute);
}

.atmosphere-indicator {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--vp-c-divider);
  flex-shrink: 0;
}

.atmosphere-btn-label {
  white-space: nowrap;
}

.atmosphere-popover {
  margin: 0;
  position: fixed;
  inset: var(--vp-nav-height) 1rem auto auto;
  width: 480px;
  padding: 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
  box-shadow: var(--vp-shadow-3);
  background: var(--vp-c-bg);
}

.panel {
  border-top: 1px solid var(--vp-c-divider);
}

.panel:first-of-type {
  border-top: none;
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  cursor: pointer;
  list-style: none;
}

.panel-header::-webkit-details-marker {
  display: none;
}

.panel-header::marker {
  content: "";
}

.panel-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.panel-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 1px solid var(--vp-c-divider);
}

.color-input {
  width: 7em;
  margin-left: auto;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 4px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  outline: none;
}

.color-input:focus {
  border-color: var(--vp-c-brand-1);
}

.color-input.invalid {
  border-color: var(--vp-c-danger-1);
}

.panel-body {
  padding: 0.25rem 1rem 0.5rem;
}

.slider-pair {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.slider-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  min-width: 10rem;
}

.slider-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.slider-row .axm-color-slider {
  flex: 1;
  min-width: 0;
}

.slider-landmark {
  position: absolute;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  border: 1.5px solid white;
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.2);
  top: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.slider-value {
  font-size: 11px;
  font-family: var(--vp-font-family-mono);
  color: var(--vp-c-text-3);
  min-width: 3em;
  text-align: right;
}

.panel-presets {
  display: flex;
  justify-content: center;
  gap: 0.375rem;
  padding: 0.375rem 0;
}

.preset-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 100px;
  background: var(--vp-c-bg);
  cursor: pointer;
  font-size: 11px;
  color: var(--vp-c-text-2);
  font-family: var(--vp-font-family-base);
  transition:
    border-color 0.15s,
    color 0.15s,
    background 0.15s;
}

.preset-btn:hover {
  color: var(--vp-c-text-1);
  border-color: var(--vp-c-border);
  background: var(--vp-c-bg-soft);
}

.preset-btn.active {
  border-color: var(--vp-c-neutral);
  color: var(--vp-c-neutral-inverse);
  background: var(--vp-c-neutral);
}

.preset-btn.active .preset-dot {
  border-color: var(--vp-c-neutral-inverse);
}

.preset-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.preset-name {
  text-transform: capitalize;
}

.reset-btn {
  margin-left: auto;
  padding: 2px 6px;
  border: none;
  border-radius: 4px;
  background: none;
  cursor: pointer;
  font-size: 13px;
  color: var(--vp-c-text-3);
  line-height: 1;
  visibility: hidden;
}

.reset-btn.visible {
  visibility: visible;
}

.reset-btn:hover {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
}

.mode-row {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.375rem 1rem;
  border-top: 1px solid var(--vp-c-divider);
}
</style>
