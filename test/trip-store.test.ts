import * as SecureStore from "expo-secure-store";
import { beforeEach, expect, test, vi } from "vitest";
import { checkItem, startTrip, tripProgress } from "@/lib/shopping-trip";
import { createTripStore } from "@/lib/trip-store";

const storage = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: vi.fn(async (key: string) => storage.get(key) ?? null),
  setItemAsync: vi.fn(async (key: string, value: string) => storage.set(key, value)),
  deleteItemAsync: vi.fn(async (key: string) => storage.delete(key)),
}));

const trip = startTrip({
  source: "plan:chat-1",
  title: "Dinners",
  items: ["Milk", "Eggs", "Bread"].map((name) => ({ name, detail: "" })),
});

beforeEach(() => {
  storage.clear();
  vi.clearAllMocks();
  vi.stubEnv("EXPO_OS", "ios");
  return () => vi.unstubAllEnvs();
});

async function open(userId: string) {
  const store = createTripStore(userId);
  await store.load();
  return store;
}

test("quick ticks all survive the app being killed", async () => {
  const store = await open("ana");
  void store.update(() => trip);
  void store.update((current) => checkItem(current!, "0", true));
  void store.update((current) => checkItem(current!, "2", true));
  await store.update((current) => checkItem(current!, "0", false));

  const { trip: reopened } = (await open("ana")).getState();
  expect(tripProgress(reopened!).inCart.map((item) => item.name)).toEqual(["Bread"]);
});

test("each account sees only its own shop, and gets it back after a switch", async () => {
  const ana = await open("ana");
  await ana.update(() => trip);
  const ben = await open("ben");
  expect(ben.getState().trip).toBeNull();
  await ben.update(() => ({ ...trip, title: "Ben’s list" }));
  expect((await open("ana")).getState().trip?.title).toBe("Dinners");
  await ben.update(() => null);
  expect((await open("ana")).getState().trip?.title).toBe("Dinners");
});

test("a shop that could not be read is never overwritten", async () => {
  await (await open("ana")).update(() => trip);
  vi.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(new Error("Locked"));
  const store = await open("ana");
  expect(store.getState().status).toBe("failed");
  await store.update(() => null);
  await store.load();
  expect(store.getState()).toMatchObject({ status: "ready", trip: { title: "Dinners" } });
});

test("a failed save keeps the tick on screen, says so, and is repaired by the next one", async () => {
  const store = await open("ana");
  await store.update(() => trip);
  vi.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error("Full"));
  await store.update((current) => checkItem(current!, "0", true));
  expect(store.getState().saveFailed).toBe(true);
  expect(tripProgress(store.getState().trip!).inCart).toHaveLength(1);

  await store.update((current) => checkItem(current!, "1", true));
  expect(store.getState().saveFailed).toBe(false);
  expect(tripProgress((await open("ana")).getState().trip!).inCart).toHaveLength(2);
});
