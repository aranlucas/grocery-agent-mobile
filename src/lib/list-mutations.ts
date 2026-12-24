import type { MutationFilters, QueryClient } from "@tanstack/react-query";
import { GroceryError, type GroceryApi, type GroceryList } from "@/lib/grocery-api";
import { groceryQueryKeys } from "@/lib/query-keys";

export type ListMutation =
  | { type: "title"; title: string }
  | { type: "add"; name: string }
  | { type: "toggle"; itemId: string; checked: boolean }
  | { type: "delete"; itemId: string };
/** `version` is the list the shopper was looking at when they made the edit. */
export type ListEdit = ListMutation & { listId: string; version: number };

const editKey = (userId: string | null | undefined) => ["edit-grocery-list", userId] as const;

export function listEditFilter(userId: string | null | undefined, listId: string): MutationFilters {
  return {
    mutationKey: editKey(userId),
    predicate: ({ state }) => {
      const edit = state.variables as { listId: string } | undefined;
      return edit?.listId === listId;
    },
  };
}

export function listMutationOptions({
  api,
  queryClient,
  userId,
  householdId,
}: {
  api: GroceryApi;
  queryClient: QueryClient;
  userId: string | null | undefined;
  householdId: string | null | undefined;
}) {
  return {
    mutationKey: editKey(userId),
    mutationFn: async (mutation: ListEdit) => {
      const { listId, version } = mutation;
      const save = (): Promise<GroceryList> => {
        switch (mutation.type) {
          case "title":
            return api.renameList(listId, mutation.title, version);
          case "add":
            return api.addItems(listId, [{ name: mutation.name }]);
          case "toggle":
            return api.updateItem(listId, mutation.itemId, { checked: mutation.checked }, version);
          case "delete":
            return api.deleteItem(listId, mutation.itemId, version);
        }
      };
      const updated = await save();
      // A confirmed edit must remain visible even if the next list fetch fails or is paused.
      const queryKey = groceryQueryKeys.list(userId, listId);
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<GroceryList>(queryKey, updated);
    },
    // Reload before the edit settles, so the next try starts from the latest version.
    onError: async (error: Error, { listId }: ListEdit) => {
      if (error instanceof GroceryError && error.kind === "stale")
        await queryClient.invalidateQueries({ queryKey: groceryQueryKeys.list(userId, listId) });
    },
    onSuccess: async (_: unknown, mutation: ListEdit) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groceryQueryKeys.list(userId, mutation.listId) }),
        queryClient.invalidateQueries({ queryKey: groceryQueryKeys.lists(userId, householdId) }),
      ]);
    },
  };
}
