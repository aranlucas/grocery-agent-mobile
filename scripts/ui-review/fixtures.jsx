// Deterministic, local-only scenarios. This file is copied into a temporary QA
// workspace by ui-review.mjs. The production app never imports it.
import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { GroceryError } from "@/lib/grocery-api";
const reviewUserId = "ui-review-user";
const listeners = new Set();
let client;
let failNext = false;
let scenario = "content";
const now = Date.now();
const ingredient = (id, name, quantity = "1", unit = "") => ({
  id,
  name,
  quantity,
  unit,
  note: "",
});
const recipe = {
  id: "recipe-1",
  household_id: null,
  title: "Lemony chickpea bowls",
  description: "A bright, easy dinner with crisp greens and a creamy yogurt dressing.",
  servings: "2",
  notes: "Keep the dressing separate until serving.",
  tags: ["Quick dinners", "Vegetarian"],
  ingredients: [
    ingredient("i1", "chickpeas", "1", "can"),
    ingredient("i2", "lemon"),
    ingredient("i3", "Greek yogurt", "1/2", "cup"),
  ],
  steps: [
    { id: "s1", instruction: "Drain the chickpeas and warm them in a pan with olive oil." },
    {
      id: "s2",
      instruction: "Stir lemon juice into the yogurt, then spoon over the chickpeas and greens.",
    },
  ],
  updated_at: now,
};
const list = {
  id: "list-1",
  title: "This week’s groceries",
  version: 1,
  updated_at: now,
  items: [
    { id: "item-1", name: "Chickpeas", quantity: 2, notes: "15 oz", checked: false },
    { id: "item-2", name: "Greek yogurt", quantity: 1, checked: false },
    { id: "item-3", name: "Lemons", quantity: 3, checked: true },
    {
      id: "item-4",
      name: "Extra-long grocery item name: organic baby spinach and mixed spring greens",
      quantity: 1,
      checked: false,
    },
  ],
};
let lists, pantry;
let view;
const emptyGrocery = {
  shopping_list: [],
  cart: [],
  product_matches: [],
  meal_plan: "",
  status: "idle",
  recipe: null,
};
function initialize(next = "content") {
  scenario = next;
  const empty = next === "empty";
  lists = empty
    ? []
    : [
        structuredClone(list),
        {
          ...structuredClone(list),
          id: "list-2",
          title: "Saturday breakfast",
        },
        {
          ...structuredClone(list),
          id: "list-3",
          title: "Dinner with friends",
          items: [],
        },
      ];
  pantry = empty
    ? []
    : [
        { name: "Olive oil", quantity: 1 },
        { name: "Rice", quantity: 2.5 },
      ];
  view = {
    revision: (view?.revision ?? 0) + 1,
    signedIn: next !== "signed-out",
    connected: next !== "disconnected",
    running: false,
    error:
      next === "chat-error" ? "Couldn’t reach Grocery Agent. Your message is ready to retry." : "",
    activeThreadId: "thread-1",
    messages: empty
      ? []
      : [
          { id: "m1", role: "user", content: "Plan an easy dinner for two." },
          {
            id: "m2",
            role: "assistant",
            content:
              "## Lemony chickpea bowls\nA bright dinner for two, ready in about 20 minutes.\n\n- Warm chickpeas with olive oil.\n- Toss with greens and a lemon yogurt dressing.\n\nYour grocery list is ready to review below.",
          },
        ],
    grocery: empty
      ? emptyGrocery
      : {
          shopping_list: ["Chickpeas", "Greek yogurt", "Lemons"],
          list_title: "Easy dinners for two",
          meal_plan:
            "### Tonight\nLemony chickpea bowls.\n\n### Tomorrow\nRoasted tomato pasta with greens.",
          weekly_deals: "Check your store for current offers.",
          recipe: structuredClone(recipe),
          status: "ready",
          product_matches: [
            {
              query: "Chickpeas",
              name: "Kroger Chickpeas",
              upc: "111",
              price: 1.25,
              size: "15 oz",
            },
            {
              query: "Greek yogurt",
              name: "Plain Greek yogurt",
              upc: "222",
              price: 4.5,
              size: "32 oz",
            },
          ],
          cart: [],
          shopping_profile: { pantry: [{ name: "Olive oil", quantity: "1", category: "Pantry" }] },
        },
  };
  listeners.forEach((fn) => fn());
  if (client) void client.resetQueries();
}
initialize();
function publish(patch) {
  view = { ...view, ...patch, revision: view.revision + 1 };
  listeners.forEach((fn) => fn());
}
function useReview() {
  const getView = () => view;
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getView,
    getView, // The web build renders each page on the server first.
  );
}
async function wait() {
  if (scenario === "loading") await new Promise((resolve) => setTimeout(resolve, 60000));
  await new Promise((resolve) => setTimeout(resolve, 350));
  if (scenario === "error" || failNext) {
    failNext = false;
    throw new Error("Could not reach Grocery Agent. Check your connection and try again.");
  }
}
const getList = (id) => {
  const result = lists.find((item) => item.id === id);
  if (!result) throw new Error("This list is no longer available.");
  return result;
};
// Like the server: an edit made from an old copy of the list is refused.
const editList = (id, version) => {
  const target = getList(id);
  if (version !== undefined && version < target.version)
    throw new GroceryError(
      "stale",
      "This list changed somewhere else. Check the latest version, then try again.",
    );
  target.version += 1;
  return target;
};
const api = {
  renameList: async (id, title, version) => {
    await wait();
    editList(id, version).title = title;
    return structuredClone(getList(id));
  },
  listPantry: async () => {
    await wait();
    return structuredClone(pantry);
  },
  addPantryItem: async (name, quantity) => {
    await wait();
    const saved = pantry.find((item) => item.name.toLowerCase() === name.toLowerCase());
    if (saved) saved.quantity += quantity;
    else pantry.push({ name, quantity });
    return structuredClone(pantry);
  },
  setPantryQuantity: async (name, quantity) => {
    await wait();
    pantry.find((item) => item.name === name).quantity = quantity;
    return structuredClone(pantry);
  },
  removePantryItem: async (name) => {
    await wait();
    pantry = pantry.filter((item) => item.name !== name);
    return structuredClone(pantry);
  },
  listHouseholds: async () => [],
  listLists: async () => {
    await wait();
    return lists.map(({ items, ...summary }) => ({ ...summary, item_count: items.length }));
  },
  getList: async (id) => {
    await wait();
    return structuredClone(getList(id));
  },
  addItems: async (id, items) => {
    await wait();
    const created = items.map((item, index) => ({
      quantity: 1,
      checked: false,
      ...item,
      id: `${Date.now()}-${index}`,
    }));
    editList(id).items.push(...created);
    return structuredClone(getList(id));
  },
  updateItem: async (id, itemId, patch, version) => {
    await wait();
    Object.assign(
      editList(id, version).items.find((item) => item.id === itemId),
      patch,
    );
    return structuredClone(getList(id));
  },
  deleteItem: async (id, itemId, version) => {
    await wait();
    editList(id, version).items = getList(id).items.filter((item) => item.id !== itemId);
    return structuredClone(getList(id));
  },
  createList: async (title, _householdId, items = []) => {
    await wait();
    const created = {
      id: `list-${Date.now()}`,
      title,
      version: 1,
      updated_at: now,
      items: items.map(({ name }, i) => ({ name, quantity: 1, id: `new-${i}`, checked: false })),
    };
    lists.unshift(created);
    return structuredClone(created);
  },
};
export function useHouseholdApi() {
  const { connected } = useReview();
  return { api, userId: reviewUserId, connected };
}
export function useGroceryState() {
  return useReview().grocery;
}
export function useGroceryMessages() {
  const state = useReview();
  return { messages: state.messages, isStreaming: state.running };
}
const threads = Array.from({ length: 5 }, (_, i) => ({
  id: `thread-${i + 1}`,
  name: [
    "Easy dinners for two",
    "A week of lunches under $50",
    "Weekend brunch with friends",
    "Vegetarian meals",
    "Pantry restock",
  ][i],
  updatedAt: new Date(now - i * 86400000).toISOString(),
}));
export function useGroceryAgent() {
  const state = useReview();
  const send = async (content) => {
    publish({
      running: true,
      error: "",
      messages: [...view.messages, { id: `m-${Date.now()}`, role: "user", content }],
    });
    try {
      await wait();
      publish({ running: false });
      return { status: "success" };
    } catch {
      publish({ running: false, error: "Couldn’t send your message. Try again." });
      return { status: "failed" };
    }
  };
  return {
    ...state,
    isRunning: state.running,
    failedInput: state.error ? "Plan dinner" : null,
    clearError: () => publish({ error: "" }),
    retry: () => send("Plan dinner"),
    send,
    stop: async () => {
      publish({ running: false });
      return { status: "stopped" };
    },
    startNewChat: async () => {
      publish({ messages: [], grocery: emptyGrocery });
      return { status: "success" };
    },
    openThread: async (id) => {
      publish({ activeThreadId: id });
      return { status: "success" };
    },
    threads: scenario === "empty" ? [] : threads,
    threadsLoading: scenario === "loading",
    threadsError: scenario === "error" ? new Error("Offline") : null,
    fetchMoreThreadsError: null,
    hasMoreThreads: false,
    isFetchingMoreThreads: false,
    refetchThreads: () => {},
    fetchMoreThreads: () => {},
  };
}
export function GroceryCopilotSession({ children }) {
  const queryClient = useQueryClient();
  useEffect(() => {
    client = queryClient;
    queryClient.setDefaultOptions({
      queries: { retry: false, staleTime: 1000 },
      mutations: { retry: false },
    });
    return () => {
      client = undefined;
    };
  }, [queryClient]);
  return children;
}
export const GroceryAgentProvider = ({ children }) => children;
export const AuthProvider = ({ children }) => children;
export function useAuth() {
  const state = useReview();
  return {
    userId: state.signedIn ? reviewUserId : null,
    isLoaded: true,
    getToken: async () => "local-fixture",
    signIn: async () => initialize("content"),
    signOut: async () => initialize("signed-out"),
    connectShopping: async () => {
      await wait();
      publish({ connected: true });
    },
    disconnectShopping: async () => publish({ connected: false }),
    getShoppingToken: async () => (state.connected ? "fixture" : null),
    shoppingConnected: state.connected,
    shoppingToken: state.connected ? "fixture" : undefined,
  };
}
globalThis.__groceryReview = {
  scenario: initialize,
  failNext: () => {
    failNext = true;
  },
  // The chat finished a run that rewrote the grocery list.
  setPlan: (shopping_list) => publish({ grocery: { ...view.grocery, shopping_list } }),
  snapshot: () => ({ scenario, lists, pantry }),
  // Edits the list as another device would, so the copy on screen is out of date.
  editElsewhere: (id) => {
    editList(id).items.push({ id: "elsewhere", name: "Paper towels", quantity: 1, checked: false });
  },
  // Ends access while content is on screen, as when the server refuses the grant.
  loseAccess: () => publish({ connected: false }),
};
