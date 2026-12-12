import { onlineManager, QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import type { HouseholdApi } from "../src/lib/household-api";
import { listEditFilter, type ListMutation, listMutationOptions } from "../src/lib/list-mutations";
import { groceryQueryKeys } from "../src/lib/query-keys";

// An edit must refresh both representations of a list without expiring another
// user's or household's data. Use the real mutation cache and query client.
test.each<[ListMutation, string, unknown[]]>([
  [
    { type: "toggle", itemId: "milk", checked: true },
    "updateItem",
    ["list", "milk", { checked: true }],
  ],
  [{ type: "delete", itemId: "milk" }, "deleteItem", ["list", "milk"]],
])(
  "list edit %j updates the server and expires only related cached views",
  async (edit, method, args) => {
    const queryClient = new QueryClient();
    const api = { [method]: vi.fn(async () => ({ title: "Weekly" })) };
    const related = [groceryQueryKeys.list("user", "list"), groceryQueryKeys.lists("user", null)];
    const unrelated = [
      groceryQueryKeys.lists("user", "household"),
      groceryQueryKeys.lists("other-user", null),
      groceryQueryKeys.list("user", "other-list"),
    ];
    for (const key of [...related, ...unrelated]) queryClient.setQueryData(key, []);
    const mutation = queryClient.getMutationCache().build(
      queryClient,
      listMutationOptions({
        api: api as unknown as HouseholdApi,
        queryClient,
        userId: "user",
        householdId: undefined,
      }),
    );
    await mutation.execute({ ...edit, listId: "list" });
    expect(api[method]).toHaveBeenCalledExactlyOnceWith(...args);
    for (const key of related) expect(queryClient.getQueryState(key)!.isInvalidated).toBe(true);
    for (const key of unrelated) expect(queryClient.getQueryState(key)!.isInvalidated).toBe(false);
    queryClient.clear();
  },
);

test("failed edits preserve cached data and remain errors for retry", async () => {
  const queryClient = new QueryClient();
  const key = groceryQueryKeys.list("user", "list");
  const cached = { title: "Original" };
  queryClient.setQueryData(key, cached);
  const failure = new Error("Offline");
  const mutation = queryClient.getMutationCache().build(
    queryClient,
    listMutationOptions({
      api: {
        deleteItem: async () => {
          throw failure;
        },
      } as unknown as HouseholdApi,
      queryClient,
      userId: "user",
      householdId: null,
    }),
  );
  await expect(mutation.execute({ type: "delete", listId: "list", itemId: "milk" })).rejects.toBe(
    failure,
  );
  expect(mutation.state.status).toBe("error");
  expect(queryClient.getQueryData(key)).toEqual(cached);
  expect(queryClient.getQueryState(key)!.isInvalidated).toBe(false);
  queryClient.clear();
});

test("reopening a list offline keeps only that list locked until the add is confirmed", async () => {
  const queryClient = new QueryClient();
  const key = groceryQueryKeys.list("user", "list");
  const oats = { id: "oats", name: "Oats", list_id: "list" };
  queryClient.setQueryData(key, { items: [] });
  const addItems = vi.fn(async () => [oats]);
  const mutation = queryClient.getMutationCache().build(
    queryClient,
    listMutationOptions({
      api: { addItems } as unknown as HouseholdApi,
      queryClient,
      userId: "user",
      householdId: null,
    }),
  );

  onlineManager.setOnline(false);
  try {
    const pending = mutation.execute({ type: "add", listId: "list", name: "Oats" });
    const [reopened] = queryClient.getMutationCache().findAll(listEditFilter("user", "list"));
    expect(reopened.state).toMatchObject({ status: "pending", isPaused: true });
    expect(queryClient.isMutating(listEditFilter("user", "other"))).toBe(0);
    expect(queryClient.isMutating(listEditFilter("other", "list"))).toBe(0);
    expect(addItems).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(key)).toEqual({ items: [] });

    onlineManager.setOnline(true);
    await queryClient.resumePausedMutations();
    await pending;
    expect(addItems).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(key)).toEqual({ items: [oats] });
    expect(queryClient.isMutating(listEditFilter("user", "list"))).toBe(0);
  } finally {
    onlineManager.setOnline(true);
    queryClient.clear();
  }
});

test("confirmed edits survive a failed refresh without changing other items", async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const key = groceryQueryKeys.list("user", "list");
  const milk = { id: "milk", name: "Milk", checked_at: null };
  const bread = { id: "bread", name: "Bread", checked_at: null };
  const checked = { ...milk, checked_at: 42, checked_by: "user" };
  queryClient.setQueryData(key, { title: "Weekly", items: [milk, bread] });
  const observer = new QueryObserver(queryClient, {
    queryKey: key,
    staleTime: Infinity,
    queryFn: async () => {
      throw new Error("Offline");
    },
  });
  const unsubscribe = observer.subscribe(() => {});
  const options = listMutationOptions({
    api: {
      updateItem: async () => checked,
      deleteItem: async () => undefined,
    } as unknown as HouseholdApi,
    queryClient,
    userId: "user",
    householdId: null,
  });
  await queryClient.getMutationCache().build(queryClient, options).execute({
    type: "toggle",
    listId: "list",
    itemId: "milk",
    checked: true,
  });
  expect(observer.getCurrentResult().isRefetchError).toBe(true);
  expect(queryClient.getQueryData(key)).toEqual({ title: "Weekly", items: [checked, bread] });
  await queryClient.getMutationCache().build(queryClient, options).execute({
    type: "delete",
    listId: "list",
    itemId: "milk",
  });
  expect(queryClient.getQueryData(key)).toEqual({ title: "Weekly", items: [bread] });
  unsubscribe();
  queryClient.clear();
});
