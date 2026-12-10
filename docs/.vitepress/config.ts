import { defineConfig } from "vitepress";
import { resolve } from "node:path";

export default defineConfig({
  title: "Axiomatic Color",
  description: "A physics engine for design — guarantees contrast correctness using APCA",
  cleanUrls: true,
  markdown: {
    math: true,
  },
  vite: {
    resolve: {
      alias: [
        {
          find: "@design-axioms/color/slider.css",
          replacement: resolve(__dirname, "../../packages/core/src/slider.css"),
        },
        {
          find: /^@design-axioms\/color$/,
          replacement: resolve(__dirname, "../../packages/core/src/browser-entry.ts"),
        },
      ],
    },
  },
  themeConfig: {
    nav: [
      { text: "Docs", link: "/" },
      { text: "Demo", link: "/demo" },
      { text: "Axiomatic", link: "https://axioms.design" },
    ],
    sidebar: [
      {
        text: "Guide",
        items: [
          { text: "Introduction", link: "/" },
          { text: "Getting Started", link: "/getting-started" },
          { text: "Why Axiomatic?", link: "/why" },
        ],
      },
      {
        text: "Concepts",
        items: [
          { text: "Surfaces", link: "/surfaces" },
          { text: "Text", link: "/text" },
          { text: "Borders", link: "/borders" },
          { text: "Atmosphere", link: "/atmosphere" },
          { text: "Composition", link: "/composition" },
          { text: "Preferences", link: "/preferences" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "Architecture", link: "/architecture" },
          { text: "Accessibility", link: "/reference/accessibility" },
          { text: "APCA Contrast", link: "/reference/apca" },
          { text: "Surface × Token Matrix", link: "/reference/grid" },
          { text: "CLI", link: "/reference/cli" },
        ],
      },
    ],
    socialLinks: [{ icon: "github", link: "https://github.com/design-axioms/axiomatic-color" }],
  },
});
