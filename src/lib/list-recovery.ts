import type { QueryClient } from "@tanstack/react-query";
import { deviceKey, deviceStore } from "@/lib/device-store";
import type { GroceryList } from "@/lib/household-api";
import type { ListMutation } from "@/lib/list-mutations";
import { groceryQueryKeys } from "@/lib/query-keys";

type Reminder = {
  action: "Add" | "Rename list to" | "Check" | "Uncheck" | "Remove";
  value: string;
};

function reminderFor(edit: ListMutation, list?: GroceryList): Reminder {
  if (edit.type === "add") return { action: "Add", value: edit.name };
  if (edit.type === "title") return { action: "Rename list to", value: edit.title };
  const value = list?.items.find((item) => item.id === edit.itemId)?.name ?? "item";
  if (edit.type === "delete") return { action: "Remove", value };
  return { action: edit.checked ? "Check" : "Uncheck", value };
}

function readReminder(raw: string | null): Reminder | "unreadable" | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    if (
      typeof saved?.value === "string" &&
      ["Add", "Rename list to", "Check", "Uncheck", "Remove"].includes(saved.action)
    )
      return saved;
  } catch {
    // An unreadable reminder still needs review before another submission.
  }
  return "unreadable";
}

export function listRecovery(
  client: QueryClient,
  userId: string | null | undefined,
  listId: string,
) {
  const queryKey = ["interrupted-list-edit", userId, listId] as const;
  const key = deviceKey("list-edit", userId ?? "", listId);

  async function clear() {
    await deviceStore.remove(key);
    client.setQueryData(queryKey, null);
  }

  return {
    query: {
      queryKey,
      enabled: Boolean(userId && listId),
      networkMode: "always" as const,
      staleTime: Infinity,
      retry: false,
      queryFn: async () => readReminder(await deviceStore.get(key)),
    },
    // TanStack runs onMutate even when offline, before the request can leave the device.
    async onMutate(edit: ListMutation) {
      if (!userId) throw new Error("Sign in again to edit this list.");
      const list = client.getQueryData<GroceryList>(groceryQueryKeys.list(userId, listId));
      const reminder = reminderFor(edit, list);
      const raw = JSON.stringify(reminder);
      try {
        await deviceStore.set(key, raw);
      } catch {
        throw new Error("Couldn’t save this edit on your device. Try again.");
      }
      client.setQueryData(queryKey, reminder);
      return true;
    },
    async onSettled(_data: unknown, _error: unknown, _edit: ListMutation, recorded?: boolean) {
      if (!recorded) return;
      try {
        await clear();
      } catch {
        // Leave the reminder for review. A cleanup failure cannot undo a confirmed edit.
      }
    },
    clear,
  };
}
