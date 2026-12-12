import type { MutationFilters, QueryClient } from "@tanstack/react-query";
import type { GroceryList, GroceryListItem, HouseholdApi } from "@/lib/household-api";
import { groceryQueryKeys } from "@/lib/query-keys";

export type ListMutation =
  | { type: "title"; title: string }
  | { type: "add"; name: string }
  | { type: "toggle"; itemId: string; checked: boolean }
  | { type: "delete"; itemId: string };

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
  api: HouseholdApi;
  queryClient: QueryClient;
  userId: string | null | undefined;
  householdId: string | null | undefined;
}) {
  return {
    mutationKey: editKey(userId),
    mutationFn: async (mutation: ListMutation & { listId: string }) => {
      const { listId } = mutation;
      if (mutation.type === "title") return api.updateList(listId, { title: mutation.title });

      // A confirmed edit must remain visible even if the next list fetch fails or is paused.
      let updateItems: (items: GroceryListItem[]) => GroceryListItem[];
      switch (mutation.type) {
        case "add": {
          const added = await api.addItems(listId, [{ name: mutation.name }]);
          updateItems = (items) => [
            ...new Map([...items, ...added].map((item) => [item.id, item])).values(),
          ];
          break;
        }
        case "toggle": {
          const updated = await api.updateItem(listId, mutation.itemId, {
            checked: mutation.checked,
          });
          updateItems = (items) => items.map((item) => (item.id === updated.id ? updated : item));
          break;
        }
        case "delete":
          await api.deleteItem(listId, mutation.itemId);
          updateItems = (items) => items.filter((item) => item.id !== mutation.itemId);
          break;
      }
      const queryKey = groceryQueryKeys.list(userId, listId);
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<GroceryList>(queryKey, (list) =>
        list?.items ? { ...list, items: updateItems(list.items) } : undefined,
      );
    },
    onSuccess: async (_: unknown, mutation: ListMutation & { listId: string }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: groceryQueryKeys.list(userId, mutation.listId) }),
        queryClient.invalidateQueries({ queryKey: groceryQueryKeys.lists(userId, householdId) }),
      ]);
    },
  };
}
