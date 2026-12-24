import { z } from "zod";
import {
  createMcpClient,
  GroceryError,
  type McpClientOptions,
  type ToolMessages,
} from "@/lib/mcp-client";

export { GroceryError } from "@/lib/mcp-client";

// Tool inputs and results are defined in aranlucas/grocery-shopping-mcp: `src/tools` and
// `src/app-results.ts`. These schemas read only what the app shows.
const listItem = z
  .object({
    id: z.string(),
    productName: z.string(),
    quantity: z.number(),
    notes: z.string().optional(),
    checked: z.boolean().default(false),
  })
  .transform(({ productName, ...item }) => ({ ...item, name: productName }));

const list = z
  .object({
    listId: z.string(),
    name: z.string(),
    version: z.number(),
    items: z.array(listItem),
  })
  .transform(({ listId, name, version, items }): GroceryList => ({
    id: listId,
    title: name,
    version,
    items,
  }));

const listSummaries = z
  .object({
    lists: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        itemCount: z.number(),
        updatedAt: z.string(),
      }),
    ),
  })
  .transform(({ lists }) =>
    lists.map(({ id, name, itemCount, updatedAt }): GroceryListSummary => ({
      id,
      title: name,
      item_count: itemCount,
      updated_at: Date.parse(updatedAt),
    })),
  );

// The two pantry tools name and order items differently. Sort, so an edit does not move rows.
const byName = (a: PantryItem, b: PantryItem) => a.name.localeCompare(b.name);
const profile = z
  .object({ pantry: z.array(z.object({ name: z.string(), quantity: z.number() })) })
  .transform(({ pantry }): PantryItem[] => pantry.sort(byName));
const inventory = z
  .object({ items: z.array(z.object({ productName: z.string(), quantity: z.number() })) })
  .transform(({ items }): PantryItem[] =>
    items.map(({ productName, quantity }) => ({ name: productName, quantity })).sort(byName),
  );

export type GroceryListItem = z.output<typeof listItem>;
export type GroceryList = {
  id: string;
  title: string;
  /** Grows with every edit. Send it with an edit, so one made from an old copy is refused. */
  version: number;
  items: GroceryListItem[];
  /** Set only on lists shared with a household. */
  household_id?: string | null;
};
export type GroceryListSummary = {
  id: string;
  title: string;
  item_count: number;
  updated_at: number;
  household_id?: string | null;
};
export type NewGroceryListItem = { name: string; quantity?: string };
export type PantryItem = { name: string; quantity: number };

// What the recipe and household screens show. No server tool returns these yet.
export type Household = { id: string; name: string; role: string; created_at: number };
export type HouseholdInvite = { code: string; household_id: string; expires_at: number };
export type RecipeIngredient = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  note: string;
};
export type NewRecipeIngredient = { name: string } & Partial<Omit<RecipeIngredient, "id" | "name">>;
export type RecipeStep = { id: string; instruction: string };
export type RecipeContent = {
  title: string;
  description?: string;
  servings?: string;
  notes?: string;
  ingredients: NewRecipeIngredient[];
  steps: string[];
  tags?: string[];
};
export type Recipe = {
  id: string;
  household_id: string | null;
  title: string;
  description: string;
  servings: string;
  notes: string;
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  tags: string[];
  updated_at: number;
};

/** Items one `create_shopping_list` or `update_shopping_list` call accepts. */
const MAX_NEW_ITEMS = 40;

function toNewItem({ name, quantity = "1" }: NewGroceryListItem) {
  const count = Number(quantity);
  // The planner may give a package size such as "15 oz". Keep it as a note on one package.
  return Number.isFinite(count) && count > 0
    ? { productName: name, quantity: count }
    : { productName: name, quantity: 1, notes: quantity };
}

const readList: ToolMessages = {
  not_found: "That list could not be found. It may have been deleted.",
  failed: "The list request failed. Try again.",
};
const editMessages: ToolMessages = {
  not_found: "That list or item is no longer there. Refresh the list and try again.",
  failed: readList.failed,
  stale: "This list changed somewhere else. Check the latest version, then try again.",
};
const pantryMessages: ToolMessages = { failed: "The pantry request failed. Try again." };

/**
 * Everything the screens read or save, as calls to the grocery MCP server. To add a feature the
 * server has gained: replace its entry in `notYetOnServer` with a `callTool`, then turn it on in
 * `features.ts`.
 */
export function createGroceryApi(options: McpClientOptions) {
  const { callTool } = createMcpClient(options);

  const editList = (listId: string, edit: Record<string, unknown>) =>
    callTool("update_shopping_list", { listId, ...edit }, list, editMessages);
  const editPantry = (pantry: Record<string, unknown>) =>
    callTool("update_inventory", { pantry }, inventory, pantryMessages);

  return {
    ...notYetOnServer,

    listLists: (householdId?: string) =>
      householdId ? unavailable() : callTool("get_shopping_list", {}, listSummaries, readList),
    getList: (listId: string) => callTool("get_shopping_list", { listId }, list, readList),
    async createList(title: string, householdId?: string, items: NewGroceryListItem[] = []) {
      if (householdId) return unavailable();
      const added = items.map(toNewItem);
      let saved = await callTool(
        "create_shopping_list",
        { name: title, items: added.slice(0, MAX_NEW_ITEMS) },
        list,
        readList,
      );
      try {
        for (let start = MAX_NEW_ITEMS; start < added.length; start += MAX_NEW_ITEMS)
          saved = await editList(saved.id, { add: added.slice(start, start + MAX_NEW_ITEMS) });
      } catch (error) {
        // Saving again starts over, so do not leave half a list behind. If this fails too, the
        // shopper sees the save error and a partial list.
        await callTool("delete_shopping_list", { listId: saved.id }, z.unknown()).catch(() => {});
        throw error;
      }
      return saved;
    },
    addItems: (listId: string, items: NewGroceryListItem[]) =>
      editList(listId, { add: items.map(toNewItem) }),
    renameList: (listId: string, title: string, version: number) =>
      editList(listId, { name: title, expectedVersion: version }),
    updateItem: (listId: string, itemId: string, patch: { checked: boolean }, version: number) =>
      editList(listId, { change: [{ itemId, ...patch }], expectedVersion: version }),
    deleteItem: (listId: string, itemId: string, version: number) =>
      editList(listId, { remove: [itemId], expectedVersion: version }),

    listPantry: () => callTool("get_shopping_profile", {}, profile, pantryMessages),
    /** The server adds the quantity to an item that is already in the pantry. */
    addPantryItem: (name: string, quantity: number) => editPantry({ add: [{ name, quantity }] }),
    setPantryQuantity: (name: string, quantity: number) =>
      editPantry({ set: [{ name, quantity }] }),
    removePantryItem: (name: string) => editPantry({ remove: [{ name }] }),
  };
}

export type GroceryApi = ReturnType<typeof createGroceryApi>;

async function unavailable(): Promise<never> {
  throw new GroceryError("unavailable", "This isn’t available in the app right now.");
}

/**
 * The server has no household, shared-list or recipe tools. The screens that need them stay
 * closed (`features.ts`), so only `listHouseholds` is ever called: nobody is in one.
 */
const notYetOnServer: {
  listHouseholds: () => Promise<Household[]>;
  createHousehold: (name: string) => Promise<Household>;
  createInvite: (householdId: string, maxUses?: number) => Promise<HouseholdInvite>;
  joinHousehold: (code: string) => Promise<Household>;
  listHouseholdLists: (householdId: string) => Promise<GroceryList[]>;
  listRecipes: (householdId?: string) => Promise<Recipe[]>;
  getRecipe: (recipeId: string) => Promise<Recipe>;
  createRecipe: (content: RecipeContent, householdId?: string) => Promise<Recipe>;
  updateRecipe: (recipeId: string, content: RecipeContent) => Promise<Recipe>;
} = {
  listHouseholds: async () => [],
  createHousehold: unavailable,
  createInvite: unavailable,
  joinHousehold: unavailable,
  listHouseholdLists: unavailable,
  listRecipes: unavailable,
  getRecipe: unavailable,
  createRecipe: unavailable,
  updateRecipe: unavailable,
};
