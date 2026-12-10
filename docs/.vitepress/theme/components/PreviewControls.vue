<script setup lang="ts">
import { computed, useId } from "vue";
import DarkToggle from "./DarkToggle.vue";

const props = withDefaults(
  defineProps<{
    hue?: number;
    chroma?: number;
    isDark?: boolean;
    keyColors?: Record<string, { hue: number; chroma: number }>;
    hideChroma?: boolean;
    hideHue?: boolean;
    vivid?: boolean;
    chromaMin?: number;
    chromaMax?: number;
    chromaStep?: number;
  }>(),
  {
    hue: 0,
    chroma: 0,
    isDark: false,
  },
);

const emit = defineEmits<{
  "update:hue": [value: number];
  "update:chroma": [value: number];
  "update:isDark": [value: boolean];
}>();

const hueListId = useId();

const landmarks = computed(() => {
  if (!props.keyColors) return [];
  return Object.entries(props.keyColors)
    .map(([name, { hue, chroma }]) => ({
      value: hue,
      color: `oklch(0.6 ${chroma} ${hue})`,
      name,
    }))
    .toSorted((a, b) => a.value - b.value);
});

function onHueInput(e: Event) {
  emit("update:hue", parseFloat((e.target as HTMLInputElement).value));
}

function onChromaInput(e: Event) {
  emit("update:chroma", parseFloat((e.target as HTMLInputElement).value));
}
</script>

<template>
  <div class="preview-controls">
    <label v-if="!hideHue" class="slider-group">
      <span class="slider-wrap">
        <input
          class="axm-color-slider"
          type="range"
          data-channel="hue"
          :data-muted="!vivid ? '' : undefined"
          aria-label="Hue"
          min="0"
          max="360"
          step="1"
          :value="hue"
          :list="landmarks.length > 0 ? hueListId : undefined"
          :style="{ '--hue': String(hue), '--chroma': String(chroma) }"
          @input="onHueInput"
        />
        <span
          v-for="item in landmarks"
          :key="item.name"
          class="slider-landmark"
          aria-hidden="true"
          :style="{
            left: `calc(0.5rem + ${item.value / 360} * (100% - 1rem))`,
            background: item.color,
          }"
        />
        <datalist v-if="landmarks.length > 0" :id="hueListId">
          <option
            v-for="item in landmarks"
            :key="item.name"
            :value="Math.round(item.value)"
            :label="item.name"
          />
        </datalist>
      </span>
      <span class="slider-val">{{ Math.round(hue) }}°</span>
    </label>

    <label v-if="!hideChroma" class="slider-group slider-group--chroma">
      <input
        class="axm-color-slider"
        type="range"
        data-channel="chroma"
        :data-muted="!vivid ? '' : undefined"
        aria-label="Chroma"
        :min="chromaMin ?? 0"
        :max="chromaMax ?? 0.4"
        :step="chromaStep ?? 0.005"
        :value="chroma"
        :style="{ '--hue': String(hue), '--chroma': String(chroma) }"
        @input="onChromaInput"
      />
      <span class="slider-val">{{ chroma.toFixed(2) }}</span>
    </label>

    <DarkToggle :model-value="isDark" @update:model-value="emit('update:isDark', $event)" />
  </div>
</template>

<style scoped>
.preview-controls {
  padding: 0.5rem 1rem;
  display: flex;
  align-items: center;
  gap: 1rem;
  background: var(--vp-c-bg-soft);
  border-bottom: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-base);
}

.slider-group {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex: 1;
  min-width: 0;
  cursor: default;
}

.slider-group--chroma {
  flex: 0.5;
}

.slider-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.slider-group .axm-color-slider {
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

.slider-val {
  font-size: 11px;
  font-family: var(--vp-font-family-mono);
  color: var(--vp-c-text-3);
  min-width: 2.5em;
  text-align: right;
  flex-shrink: 0;
}
</style>
