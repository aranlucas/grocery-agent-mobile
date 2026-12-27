import { afterEach, expect, test, vi } from "vitest";
import { createTokenCache } from "@/lib/token-cache";

const secureStore = vi.hoisted(() => ({
  getItemAsync: vi.fn(async () => {
    throw new Error("unavailable on web");
  }),
  setItemAsync: vi.fn(async () => {
    throw new Error("unavailable on web");
  }),
}));
vi.mock("expo-secure-store", () => secureStore);

afterEach(() => vi.unstubAllEnvs());

test("web keeps the session grant in memory instead of calling the unsupported secure store", async () => {
  vi.stubEnv("EXPO_OS", "web");
  const cache = createTokenCache();
  expect(await cache.getToken("grant")).toBeNull();
  await cache.saveToken("grant", "synthetic-refresh");
  expect(await cache.getToken("grant")).toBe("synthetic-refresh");
  expect(secureStore.getItemAsync).not.toHaveBeenCalled();
  expect(secureStore.setItemAsync).not.toHaveBeenCalled();
});

test("native builds use the secure store", async () => {
  vi.stubEnv("EXPO_OS", "ios");
  secureStore.getItemAsync.mockResolvedValueOnce("stored" as never);
  secureStore.setItemAsync.mockResolvedValueOnce(undefined as never);
  const cache = createTokenCache();
  await cache.saveToken("grant", "x");
  expect(secureStore.setItemAsync).toHaveBeenCalledWith("grant", "x");
  expect(await cache.getToken("grant")).toBe("stored");
});
