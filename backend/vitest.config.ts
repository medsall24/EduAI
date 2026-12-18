
import "dotenv/config";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/integration/**"],
    environment: "node",
    setupFiles: ["tests/setup/rate-limit-env.ts"],
    testTimeout: 10_000,
    hookTimeout: 10_000,
  },
});
