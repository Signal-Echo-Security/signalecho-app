import { defineConfig } from "vitest/config";

export default defineConfig({
  cacheDir: ".vite",
  test: {
    environment: "jsdom",
    testTimeout: 60000,
    hookTimeout: 30000,
    include: ["test/*.test.mjs"],
    coverage: {
      provider: "istanbul",
      include: ["src/**/*.ts", "src/**/*.tsx"],
      reporter: ["text", "lcovonly"],
      thresholds: { 100: true },
    },
  },
});
