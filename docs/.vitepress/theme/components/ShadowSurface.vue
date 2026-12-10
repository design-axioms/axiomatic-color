<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { useShadowRoot } from "../composables/useShadowRoot";
import { useDarkMode } from "../composables/useDarkMode";
import { useThemeBuilder } from "../composables/useThemeBuilder";
import { useReactiveTheme } from "../composables/useReactiveTheme";

const props = defineProps<{
  /** HTML to render inside the shadow root */
  html: string;
  /** Surface class for the wrapper, e.g. "surface-page" */
  surface?: string;
  /** Extra CSS to inject alongside the system sheet */
  extraCss?: string;
}>();

const hostEl = ref<HTMLElement | null>(null);
const { isDark } = useDarkMode();
const { theme, ready } = useReactiveTheme();

const baseSheet = (() => {
  if (typeof CSSStyleSheet === "undefined") return null;
  const s = new CSSStyleSheet();
  s.replaceSync(`.shadow-surface-root { padding: 1.25rem; }`);
  return s;
})();

const extraSheet = computed(() => {
  if (!props.extraCss || typeof CSSStyleSheet === "undefined") return null;
  const s = new CSSStyleSheet();
  s.replaceSync(props.extraCss);
  return s;
});

const sheets = computed(() => {
  const result: CSSStyleSheet[] = [];
  if (baseSheet) result.push(baseSheet);
  if (theme.value) result.push(theme.value.sheet);
  if (extraSheet.value) result.push(extraSheet.value);
  return result;
});

const shadow = useShadowRoot(hostEl, sheets);

useThemeBuilder(hostEl);

// Wait for the reactive theme to be ready before rendering
ready.then(() => {
  renderContent();
});

// Render HTML into shadow DOM.
// Two-level structure: outer sets the site's color-scheme mode,
// inner has the surface class. This lets inverted surfaces like
// .surface-spotlight override color-scheme without fighting inline styles.
watch([shadow, theme, () => props.html], renderContent);

function syncOuterClasses() {
  if (!shadow.value || typeof document === "undefined") return;
  const outer = shadow.value.querySelector(".shadow-surface-outer") as HTMLElement | null;
  if (!outer) return;
  outer.style.colorScheme = isDark.value ? "dark" : "light";
  // Mirror simulation classes inside the shadow root so Firefox and Safari
  // (which do not support :host-context()) receive HC/FC simulation toggles.
  outer.classList.toggle("hc-simulate", document.documentElement.classList.contains("hc-simulate"));
  outer.classList.toggle("fc-simulate", document.documentElement.classList.contains("fc-simulate"));
}

function renderContent() {
  if (!shadow.value || !theme.value) return;
  const surface = props.surface ?? "surface-page";
  shadow.value.innerHTML = `<div class="shadow-surface-outer"><div class="shadow-surface-root ${surface}">${props.html}</div></div>`;
  syncOuterClasses();
}

watch(isDark, syncOuterClasses);

let rootClassObserver: MutationObserver | null = null;
onMounted(() => {
  if (typeof MutationObserver === "undefined") return;
  rootClassObserver = new MutationObserver(syncOuterClasses);
  rootClassObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
});

onUnmounted(() => {
  rootClassObserver?.disconnect();
  rootClassObserver = null;
});
</script>

<template>
  <div ref="hostEl" class="shadow-surface-host" />
</template>

<style scoped>
.shadow-surface-host {
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--vp-c-divider);
}
</style>
