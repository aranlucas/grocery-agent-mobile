// Run the actual app screens with deterministic local data in a separate workspace.
// No production imports, authentication bypass, or live API writes are involved.
import { cpSync, rmSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
const source = resolve(import.meta.dirname, "..");
const target = mkdtempSync(join(tmpdir(), "grocery-ui-review-"));
process.on("exit", () => rmSync(target, { recursive: true, force: true }));
for (const name of [
  "src",
  "index.js",
  "app.json",
  "app.config.js",
  "metro.config.js",
  "tsconfig.json",
  "package.json",
  "assets",
  "plugins",
])
  cpSync(join(source, name), join(target, name), { recursive: true });
symlinkSync(join(source, "node_modules"), join(target, "node_modules"), "dir");
cpSync(join(source, "scripts/ui-review/fixtures.jsx"), join(target, "src/review-fixtures.jsx"));
for (const name of [
  "components/grocery-agent-provider",
  "components/grocery-copilot-session",
  "hooks/use-household-api",
  "hooks/use-grocery-agent",
  "shared-auth",
]) {
  rmSync(join(target, `src/${name}.ts`), { force: true });
  writeFileSync(join(target, `src/${name}.tsx`), 'export * from "@/review-fixtures";\n');
}
writeFileSync(
  join(target, "src/lib/sentry.ts"),
  "export const Sentry = { wrap: (component) => component, captureException: () => {} };\n",
);
writeFileSync(
  join(target, "metro.config.js"),
  `const { getDefaultConfig } = require('expo/metro-config');
const { withUniwindConfig } = require('uniwind/metro');
const config = getDefaultConfig(__dirname);
config.watchFolders = [${JSON.stringify(source)}];
module.exports = withUniwindConfig(config, { cssEntryFile: './src/global.css', dtsFile: './src/uniwind-types.d.ts', polyfills: { rem: 14 } });
`,
);
mkdirSync(join(target, ".expo"), { recursive: true });
// Metro's shared cache stores the route folder of the workspace that filled it.
const cache = join(target, ".cache");
mkdirSync(cache);
console.log(
  `UI review workspace: ${target}\nLocal sample data only. Set scenarios using globalThis.__groceryReview.scenario('content' | 'empty' | 'loading' | 'error' | 'disconnected' | 'chat-error' | 'signed-out').`,
);
// Export only to a fresh directory. Expo clears its output directory before writing.
const output = process.argv.includes("--export")
  ? mkdtempSync(join(tmpdir(), "review-web-"))
  : null;
const child = spawn(
  join(source, "node_modules/.bin", output ? "expo" : "expo-agent-cli"),
  output
    ? ["export", "--platform", "web", "--max-workers", "2", "--output-dir", output]
    : ["start", "--localhost", "--dev-client", "--port", process.env.PORT ?? "8082"],
  {
    cwd: target,
    env: {
      ...process.env,
      TMPDIR: cache,
      EXPO_PUBLIC_AUTH_CLIENT_ID: "review-client",
      EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL: "https://example.invalid",
      EXPO_PUBLIC_SENTRY_DSN: "",
    },
    stdio: "inherit",
  },
);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  if (output && code === 0) console.log(`UI review export: ${output}`);
  process.exit(code ?? 1);
});
