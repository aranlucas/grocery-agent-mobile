import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const adapters = fileURLToPath(new URL("./test/helpers/grocery-agent.ts", import.meta.url));

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: [
      { find: /^@\/shared-auth$/, replacement: adapters },
      { find: /^@copilotkit\/react-native\/headless$/, replacement: adapters },
      // tsconfigPaths skips importers outside tsconfig, such as the .jsx review fixtures.
      { find: /^@\//, replacement: fileURLToPath(new URL("./src/", import.meta.url)) },
    ],
  },
  test: {
    include: ["test/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    maxWorkers: 1,
    sequence: { concurrent: false },
  },
});
