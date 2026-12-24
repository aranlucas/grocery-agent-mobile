import type { E2EConfig } from "e2e";
import { mobile } from "@e2e-dev/mobile";
import { web } from "@e2e-dev/web";

export default {
  targets: [
    {
      name: "android",
      engine: mobile({ platform: "android" }),
      app: { bundleId: "dev.agents.grocery.e2e" },
    },
    {
      // The real screens on the local sample data from scripts/ui-review/fixtures.jsx.
      name: "web",
      engine: web(),
      app: {
        url: "http://127.0.0.1:0",
        // Each page request starts another full bundle until the first one finishes, and polling a
        // page ran Metro out of memory on a busy machine. This path answers without bundling.
        readyUrl: "http://127.0.0.1:{port}/status",
        command: {
          executable: "node",
          args: ["scripts/ui-review.mjs"],
          env: { CI: "1", EXPO_NO_TELEMETRY: "1", PORT: "{port}" },
          // A cold bundle takes about 80s on a CI runner that is also building the native exports.
          startupTimeout: 300_000,
          log: ".e2e/logs/ui-review.log",
        },
      },
    },
  ],
  tests: ["e2e/*.e2e.ts"],
  workers: 1,
  retries: 0,
  timeout: 120_000,
  assertionTimeout: 15_000,
  reporters: ["list", "junit"],
} satisfies E2EConfig;
