// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

import solidJs from "@astrojs/solid-js";

export default defineConfig({
  image: {
    domains: ["commons.wikimedia.org"],
  },
  vite: {
    plugins: [tailwindcss()],
  },
  integrations: [solidJs()],
  experimental: {
    chromeDevtoolsWorkspace: true,
    fonts: [
      {
        provider: "local",
        name: "Chile",
        cssVariable: "--font-gobcl",
        variants: [
          {
            weight: "300",
            style: "normal",
            src: ["./src/assets/gobCl/gobCl_Light.otf"],
          },
          {
            weight: "700",
            style: "normal",
            src: ["./src/assets/gobCl/gobCl_Bold.otf"],
          },
          {
            weight: "400",
            style: "normal",
            src: ["./src/assets/gobCl/gobCl_Regular.otf"],
          },
          {
            weight: "900",
            style: "normal",
            src: ["./src/assets/gobCl/gobCl_Heavy.otf"],
          },
        ],
      },
    ],
  },
});
