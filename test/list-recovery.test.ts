import { onlineManager, QueryClient } from "@tanstack/react-query";
import { beforeEach, expect, test, vi } from "vitest";
import * as SecureStore from "expo-secure-store";
import type { GroceryApi } from "../src/lib/grocery-api";
import { listMutationOptions } from "../src/lib/list-mutations";
import { listRecovery } from "../src/lib/list-recovery";
import { groceryQueryKeys } from "../src/lib/query-keys";

const storage = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => storage.get(key) ?? null,
  setItemAsync: vi.fn(async (key: string, value: string) => storage.set(key, value)),
  deleteItemAsync: vi.fn(async (key: string) => storage.delete(key)),
}));

beforeEach(() => {
  storage.clear();
  vi.stubEnv("EXPO_OS", "ios");
  return () => vi.unstubAllEnvs();
});

test("a paused add survives a restart for only the original user and list, without replay", async () => {
  const original = new QueryClient();
  const addItems = vi.fn(async () => ({ items: [{ id: "oats", name: "Oats" }] }));
  const recovery = listRecovery(original, "user", "weekly");
  const mutation = original.getMutationCache().build(original, {
    ...listMutationOptions({
      api: { addItems } as unknown as GroceryApi,
      queryClient: original,
      userId: "user",
      householdId: null,
    }),
    onMutate: recovery.onMutate,
    onSettled: recovery.onSettled,
  });
  onlineManager.setOnline(false);
  try {
    void mutation.execute({ type: "add", listId: "weekly", version: 1, name: "Oats" });
    await vi.waitFor(() => expect(storage.size).toBe(1));
    expect(mutation.state.isPaused).toBe(true);
    original.clear();

    const restarted = new QueryClient();
    const reopened = listRecovery(restarted, "user", "weekly");
    expect(await restarted.fetchQuery(reopened.query)).toEqual({ action: "Add", value: "Oats" });
    expect(await restarted.fetchQuery(listRecovery(restarted, "other", "weekly").query)).toBeNull();
    expect(await restarted.fetchQuery(listRecovery(restarted, "user", "other").query)).toBeNull();
    onlineManager.setOnline(true);
    await restarted.resumePausedMutations();
    expect(addItems).not.toHaveBeenCalled();
    await reopened.clear();
    expect(await restarted.fetchQuery(reopened.query)).toBeNull();
    expect(storage.size).toBe(0);
    restarted.clear();
  } finally {
    onlineManager.setOnline(true);
  }
});

test("an interrupted removal identifies the item even if it is gone after restart", async () => {
  const original = new QueryClient();
  original.setQueryData(groceryQueryKeys.list("user", "weekly"), {
    items: [
      { id: "milk", name: "Milk" },
      { id: "bread", name: "Bread" },
    ],
  });
  await listRecovery(original, "user", "weekly").onMutate({ type: "delete", itemId: "milk" });
  original.clear();
  const restarted = new QueryClient();
  expect(await restarted.fetchQuery(listRecovery(restarted, "user", "weekly").query)).toEqual({
    action: "Remove",
    value: "Milk",
  });
  restarted.clear();
});

test("storage failure blocks sending, and a confirmed edit clears the restart reminder", async () => {
  const client = new QueryClient();
  const recovery = listRecovery(client, "user", "weekly");
  const submit = vi.fn(async () => "saved");
  const options = {
    mutationFn: submit,
    onMutate: recovery.onMutate,
    onSettled: recovery.onSettled,
  };
  const edit = { type: "title", title: "Weekend" } as const;
  vi.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error("Device full"));
  await expect(client.getMutationCache().build(client, options).execute(edit)).rejects.toThrow(
    "device",
  );
  expect(submit).not.toHaveBeenCalled();

  await client.getMutationCache().build(client, options).execute(edit);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(storage.size).toBe(0);
  expect(await client.fetchQuery(recovery.query)).toBeNull();

  vi.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error("Locked"));
  await expect(client.getMutationCache().build(client, options).execute(edit)).resolves.toBe(
    "saved",
  );
  const restarted = new QueryClient();
  expect(await restarted.fetchQuery(listRecovery(restarted, "user", "weekly").query)).toEqual({
    action: "Rename list to",
    value: "Weekend",
  });
  restarted.clear();
  client.clear();
});
