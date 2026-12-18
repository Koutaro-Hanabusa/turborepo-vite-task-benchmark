import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ignorePatterns: ["**/dist/**", "node_modules/**", "results/**"],
  },
  lint: {
    ignorePatterns: ["**/dist/**", "node_modules/**", "results/**"],
  },
});
