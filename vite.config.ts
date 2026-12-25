import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative paths so the build works from tinker-bin.github.io/round-earth-lab/ or any folder.
export default defineConfig({ base: "./", plugins: [react(), tailwindcss()], build: { rolldownOptions: { output: { codeSplitting: false } }, chunkSizeWarningLimit: 700 } });
