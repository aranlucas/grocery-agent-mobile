import { afterEach, expect, test, vi } from "vitest";
import app from "../app.json";

const { extra, init } = vi.hoisted(() => ({
  extra: { copilotKitRuntimeUrl: "" },
  init: vi.fn<(options: { tracePropagationTargets: (string | RegExp)[] }) => void>(),
}));
vi.mock("expo-constants", () => ({ default: { expoConfig: { extra } } }));
vi.mock("@sentry/react-native", () => ({ init }));

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  init.mockClear();
});

async function targetsFor(url: string) {
  extra.copilotKitRuntimeUrl = url;
  vi.stubEnv("EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL", undefined);
  await import("@/lib/sentry");
  return init.mock.calls[0][0].tracePropagationTargets;
}

test("gateway traces follow the Expo default without a duplicate environment setting", async () => {
  const gateway = app.expo.extra.copilotKitRuntimeUrl;
  const targets = await targetsFor(gateway);
  expect(targets).toContain("localhost");
  expect(targets[1]).toBeInstanceOf(RegExp);
  expect(gateway + "/session").toMatch(targets[1]);
  expect(gateway + ".invalid/session").not.toMatch(targets[1]);
  expect("https://other.invalid/?next=" + gateway).not.toMatch(targets[1]);
});

test("an overridden gateway only traces its configured path", async () => {
  const targets = await targetsFor("https://fixture.test/api/");
  expect("https://fixture.test/api/session").toMatch(targets[1]);
  expect("https://fixture.test/api-other").not.toMatch(targets[1]);
  expect("https://fixtureXtest/api").not.toMatch(targets[1]);
  expect(app.expo.extra.copilotKitRuntimeUrl).not.toMatch(targets[1]);
});

test("invalid runtime config still lets the app show its configuration error", async () => {
  expect(await targetsFor("http://insecure.test")).toEqual(["localhost"]);
});
