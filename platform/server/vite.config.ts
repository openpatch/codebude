import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: fileURLToPath(new URL("./src/web", import.meta.url)),
  base: "./",
  plugins: [react()],
  build: {
    target: "es2023",
    license: { fileName: "app.license.md" },
    outDir: fileURLToPath(new URL("../../packages/ide/dist/app", import.meta.url)),
    emptyOutDir: false,
    // These are also served independently by the standalone IDE distribution.
    rolldownOptions: {
      external: /^\.{1,2}\/(standalone\/codebude-(files|ide)|templates|version)\.js$/,
      output: { entryFileNames: "app.js", chunkFileNames: "[name]-[hash].js" },
    },
  },
});
