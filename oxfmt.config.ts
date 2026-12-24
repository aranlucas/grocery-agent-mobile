import { format } from "@aranlucas/oxforge/format";

export default format({
  ignorePatterns: [
    "AGENTS.md",
    "CHANGELOG.md",
    "android/**",
    "ios/**",
    "src/uniwind-types.d.ts",
    "pnpm-lock.yaml",
  ],
  sortTailwindcss: { stylesheet: "./src/global.css" },
});
