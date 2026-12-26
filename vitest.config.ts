import { resolve } from "path";
import { defineConfig } from "vitest/config";

const root = __dirname;

export default defineConfig({
  root,
  resolve: {
    alias: {
      "@pdfly/shared": resolve(root, "packages/shared/src/index.ts"),
      "@pdfly/pdf-engine": resolve(root, "packages/pdf-engine/src/index.ts"),
      "@pdfly/storage": resolve(root, "packages/storage/src/index.ts"),
      "@pdfly/runner": resolve(root, "packages/runner/src/index.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
