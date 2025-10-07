// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  image: {
    domains: ["commons.wikimedia.org"],
  },
  vite: {
    // @ts-expect-error it seems that vite wasn't resolved correctly
    plugins: [tailwindcss()],
  },
});
