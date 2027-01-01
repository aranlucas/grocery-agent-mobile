import { z } from "zod";
import { type DisplayGroceryState, pantryNames } from "@/lib/grocery-state";
import { words } from "@/lib/words";

// A shop is a copy of a list kept on this device. Ticks are never sent anywhere.
const itemSchema = z.object({
  id: z.string(),
  name: z.string(),
  detail: z.string(),
  upc: z.string().optional(),
  checked: z.boolean(),
  /** The list no longer has this item. It stays here so its tick is not lost. */
  offList: z.boolean(),
});
const tripSchema = z.object({
  /** What the list was copied from, such as one chat. Other kinds of list can add their own. */
  source: z.string(),
  title: z.string(),
  items: z.array(itemSchema),
  /** Changes to the list since shopping started that the shopper has not dismissed. */
  changes: z.object({
    added: z.array(z.string()),
    removed: z.array(z.string()),
    reworded: z.array(z.object({ id: z.string(), from: z.string(), to: z.string() })),
  }),
});

export type TripItem = z.infer<typeof itemSchema>;
export type ShoppingTrip = z.infer<typeof tripSchema>;
export type ShoppingList = {
  source: string;
  title: string;
  items: { name: string; detail: string; upc?: string }[];
};

const NO_CHANGES: ShoppingTrip["changes"] = { added: [], removed: [], reworded: [] };

export function parseTrip(raw: string | null): ShoppingTrip | null {
  if (!raw) return null;
  try {
    return tripSchema.safeParse(JSON.parse(raw)).data ?? null;
  } catch {
    return null;
  }
}

export const planSource = (threadId: string) => `plan:${threadId}`;

/** The list in the grocery agent's state. It arrives with the chat, not from the saved-list API. */
export function planList(state: DisplayGroceryState, threadId: string): ShoppingList {
  const matches = new Map(
    state.product_matches?.map((match) => [match.query.trim().toLocaleLowerCase(), match]),
  );
  const pantry = pantryNames(state.shopping_profile?.pantry ?? []);
  return {
    source: planSource(threadId),
    title: state.list_title?.trim() || "Your grocery list",
    items: (state.shopping_list ?? []).flatMap((entry) => {
      const name = entry.trim();
      if (!name) return [];
      const match = matches.get(name.toLocaleLowerCase());
      const detail = [
        pantry.has(name.toLocaleLowerCase()) ? "Already in pantry" : null,
        match && match.name !== name ? match.name : null,
        match?.size,
      ];
      return [{ name, detail: detail.filter(Boolean).join(" · "), upc: match?.upc }];
    }),
  };
}

export function startTrip(list: ShoppingList): ShoppingTrip {
  return {
    source: list.source,
    title: list.title,
    items: list.items.map((item, index) => ({
      ...item,
      id: String(index),
      checked: false,
      offList: false,
    })),
    changes: NO_CHANGES,
  };
}

export function checkItem(trip: ShoppingTrip, id: string, checked: boolean): ShoppingTrip {
  return {
    ...trip,
    items: trip.items.map((item) => (item.id === id ? { ...item, checked } : item)),
  };
}

/** An item taken off the list is only worth showing while it is in the cart. */
export function tripProgress(trip: ShoppingTrip) {
  return {
    toGet: trip.items.filter((item) => !item.checked && !item.offList),
    inCart: trip.items.filter((item) => item.checked),
  };
}

const wording = (name: string) => words(name).join(" ");
// "2 onions" and "3 onions" are the same item in a different amount.
const withoutAmounts = (name: string) =>
  words(name)
    .filter((word) => !/^\p{N}/u.test(word))
    .join(" ");

/** Bring a changed list into a shop that has already started, keeping every tick. */
export function followList(trip: ShoppingTrip, list: ShoppingList): ShoppingTrip {
  // An empty list means the chat is still loading or was cleared, not that there is nothing to buy.
  if (list.source !== trip.source || !list.items.length) return trip;

  const old = new Set(trip.items);
  const matched = new Map<ShoppingList["items"][number], TripItem>();
  const pair = (identity: (item: { name: string; upc?: string }) => string | undefined) => {
    for (const next of list.items) {
      const key = matched.has(next) ? undefined : identity(next);
      // Similar wording must never transfer a tick between two known products.
      const same =
        key &&
        [...old].find(
          (item) => (!item.upc || !next.upc || item.upc === next.upc) && identity(item) === key,
        );
      if (!same) continue;
      matched.set(next, same);
      old.delete(same);
    }
  };
  pair((item) => wording(item.name));
  pair((item) => item.upc);
  pair((item) => withoutAmounts(item.name));

  let nextId = Math.max(-1, ...trip.items.map((item) => Number(item.id))) + 1;
  const onList = list.items.map((next): TripItem => {
    const same = matched.get(next);
    return {
      ...next,
      id: same?.id ?? String(nextId++),
      checked: same?.checked ?? false,
      offList: false,
    };
  });
  const offList = [...old].map((item) => ({ ...item, offList: true }));
  const items = [...onList, ...offList];

  const before = new Map(trip.items.map((item) => [item.id, item]));
  const added = onList.filter((item) => before.get(item.id)?.offList ?? true);
  const removed = offList.filter((item) => !before.get(item.id)?.offList);
  const reworded = onList.flatMap((item) => {
    const from = before.get(item.id)?.name;
    if (!from || wording(from) === wording(item.name)) return [];
    // After two unseen changes, compare with the wording the shopper last saw.
    const seen = trip.changes.reworded.find((change) => change.id === item.id)?.from ?? from;
    return [{ id: item.id, from: seen, to: item.name }];
  });
  const updated = { ...trip, title: list.title, items };
  if (!added.length && !removed.length && !reworded.length)
    return JSON.stringify(updated) === JSON.stringify(trip) ? trip : updated;

  // Distinguish replacements even when both entries are called "Yogurt".
  const label = (item: TripItem) => {
    const other = items.find((entry) => entry.name === item.name && entry.upc !== item.upc);
    if (!other || !item.upc) return item.name;
    const detail = item.detail && item.detail !== other.detail ? item.detail : `UPC ${item.upc}`;
    return `${item.name} (${detail})`;
  };

  // Cancel one opposite change at a time when a substitution is undone before dismissal.
  const { changes } = trip;
  const pendingAdded = [...changes.added];
  const pendingRemoved = [...changes.removed];
  const record = (name: string, pending: string[], opposite: string[]) => {
    const index = opposite.indexOf(name);
    if (index === -1) pending.push(name);
    else opposite.splice(index, 1);
  };
  for (const item of added) record(label(item), pendingAdded, pendingRemoved);
  for (const item of removed) record(label(item), pendingRemoved, pendingAdded);
  return {
    ...updated,
    changes: {
      added: pendingAdded,
      removed: pendingRemoved,
      reworded: [
        ...changes.reworded.filter(({ id }) => !reworded.some((change) => change.id === id)),
        // A wording changed back to what the shopper last saw is no change.
        ...reworded.filter(({ from, to }) => wording(from) !== wording(to)),
      ],
    },
  };
}

export function dismissChanges(trip: ShoppingTrip): ShoppingTrip {
  return { ...trip, changes: NO_CHANGES };
}

export function hasChanges({ changes }: ShoppingTrip) {
  return changes.added.length + changes.removed.length + changes.reworded.length > 0;
}
