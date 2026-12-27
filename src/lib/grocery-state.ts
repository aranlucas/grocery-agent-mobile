import type {
  CartItem,
  GroceryState,
  ProductMatch,
  RecipeDraft,
  RecipeDraftIngredient,
  ShoppingPantryItem,
  ShoppingProfile,
} from "@/lib/grocery-contracts";

export type DisplayTextMessage = {
  id: string;
  role: "user" | "assistant" | "reasoning";
  content: string;
};

export type DisplayToolCall = {
  id: string;
  role: "tool";
  name: string;
  parameters: unknown;
  result?: unknown;
  status: "running" | "complete" | "failed";
};

export type DisplayMessage = DisplayTextMessage | DisplayToolCall;

/**
 * What the screens read from the agent state. Raw state and rollback keep the full gateway
 * type; the display copy leaves out fields no screen shows, so a change to only those fields
 * does not produce a new state.
 */
export type DisplayGroceryState = Omit<
  GroceryState,
  "shopping_profile" | "review_summary" | "kroger_connected"
> & {
  shopping_profile?: Pick<ShoppingProfile, "pantry"> & Partial<ShoppingProfile>;
};

export const INITIAL_GROCERY_STATE: GroceryState = {
  shopping_list: [],
  list_title: "",
  product_matches: [],
  cart: [],
  shopping_profile: {
    pantry: [],
    equipment: [],
    recent_orders: [],
    frequent_items: [],
  },
  meal_plan: "",
  recipe: {
    title: "",
    description: "",
    servings: "",
    notes: "",
    ingredients: [],
    steps: [],
    tags: [],
  },
  weekly_deals: "",
  status: "idle",
  notes: "",
  review_summary: "",
  kroger_connected: false,
};

type ToolCall = {
  id: string;
  name: string;
  parameters: unknown;
};

function textFromContent(content: unknown): string {
  if (typeof content === "string") return content.trim();
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (!part || typeof part !== "object") return "";
      const record = part as Record<string, unknown>;
      return typeof record.text === "string" ? record.text : "";
    })
    .filter(Boolean)
    .join("\n")
    .trim();
}

export function toDisplayMessage(
  record: Record<string, unknown>,
  index: number,
): DisplayTextMessage | null {
  if (record.role !== "user" && record.role !== "assistant" && record.role !== "reasoning") {
    return null;
  }
  const content = textFromContent(record.content);
  if (!content) return null;
  return {
    id: typeof record.id === "string" ? record.id : `${record.role}-${index}`,
    role: record.role,
    content,
  };
}

function recordValue(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function decodedValue(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return trimmed;
  }
}

// The SDK replaces a message to change it and keeps the same object otherwise, so each one's JSON
// needs decoding only once however many times a streaming reply updates the conversation.
function oncePerMessage<T>(decode: (message: Record<string, unknown>) => T) {
  const decoded = new WeakMap<object, { value: T }>();
  return (message: Record<string, unknown>): T => {
    const known = decoded.get(message);
    if (known) return known.value;
    const value = decode(message);
    decoded.set(message, { value });
    return value;
  };
}

const messageResult = oncePerMessage((message) => decodedValue(textFromContent(message.content)));

const messageToolCalls = oncePerMessage((message): ToolCall[] => {
  if (!Array.isArray(message.toolCalls)) return [];
  return message.toolCalls.flatMap((value, index) => {
    const call = recordValue(value);
    const fn = recordValue(call?.function);
    if (!call || !fn || typeof fn.name !== "string") return [];
    return [
      {
        id:
          typeof call.id === "string"
            ? call.id
            : `${typeof message.id === "string" ? message.id : "tool"}-${index}`,
        name: fn.name,
        parameters: decodedValue(fn.arguments),
      },
    ];
  });
});

function toolFailed(result: unknown): boolean {
  const record = recordValue(result);
  return record?.ok === false || record?.error != null;
}

export function toDisplayMessages(messages: readonly unknown[]): DisplayMessage[] {
  const records = messages.map(recordValue).filter((message) => message !== null);
  const toolResults = new Map<string, unknown>();
  for (const message of records) {
    if (message.role === "tool" && typeof message.toolCallId === "string") {
      toolResults.set(message.toolCallId, messageResult(message));
    }
  }

  const items: DisplayMessage[] = [];
  for (const [index, message] of records.entries()) {
    if (message.role === "assistant") {
      for (const toolCall of messageToolCalls(message)) {
        const hasResult = toolResults.has(toolCall.id);
        const result = toolResults.get(toolCall.id);
        const failed = hasResult && toolFailed(result);
        items.push({
          id: toolCall.id,
          role: "tool",
          name: toolCall.name,
          parameters: toolCall.parameters,
          ...(hasResult ? { result } : {}),
          status: !hasResult ? "running" : failed ? "failed" : "complete",
        });
      }
    }

    const textMessage = toDisplayMessage(message, index);
    if (!textMessage) continue;
    const previous = items.at(-1);
    if (textMessage.role === "reasoning" && previous?.role === "reasoning") {
      if (textMessage.content !== previous.content) {
        previous.content = `${previous.content}\n\n${textMessage.content}`;
      }
      continue;
    }
    items.push(textMessage);
  }
  return items;
}

const displayMessageRevisionCache = new WeakMap<DisplayMessage, string>();

function displayMessageRevision(message: DisplayMessage): string {
  const cached = displayMessageRevisionCache.get(message);
  if (cached !== undefined) return cached;

  const revision =
    message.role === "tool"
      ? JSON.stringify([message.name, message.status, message.parameters, message.result])
      : message.content;
  displayMessageRevisionCache.set(message, revision);
  return revision;
}

function sameDisplayMessage(prior: DisplayMessage, next: DisplayMessage): boolean {
  if (
    prior.role === "tool" &&
    next.role === "tool" &&
    prior.name === next.name &&
    prior.status === next.status &&
    prior.parameters === next.parameters &&
    prior.result === next.result
  ) {
    return true;
  }
  return displayMessageRevision(prior) === displayMessageRevision(next);
}

export function stabilizeDisplayMessages(
  previous: readonly DisplayMessage[],
  next: readonly DisplayMessage[],
): DisplayMessage[] {
  const previousByIdentity = new Map(
    previous.map((message) => [`${message.role}:${message.id}`, message]),
  );
  const stable = next.map((message) => {
    const prior = previousByIdentity.get(`${message.role}:${message.id}`);
    return prior && sameDisplayMessage(prior, message) ? prior : message;
  });

  return stable.length === previous.length &&
    stable.every((message, index) => message === previous[index])
    ? (previous as DisplayMessage[])
    : stable;
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function cartItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CartItem => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return (
      typeof record.name === "string" &&
      typeof record.quantity === "number" &&
      Number.isFinite(record.quantity) &&
      (record.price === undefined ||
        (typeof record.price === "number" && Number.isFinite(record.price)))
    );
  });
}

function pantryItems(value: unknown): ShoppingPantryItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is ShoppingPantryItem => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return (
      typeof record.name === "string" &&
      typeof record.quantity === "number" &&
      typeof record.added_at === "number" &&
      (record.expires_at === undefined || typeof record.expires_at === "number")
    );
  });
}

function productMatches(value: unknown): ProductMatch[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is ProductMatch => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return (
      typeof record.query === "string" &&
      typeof record.name === "string" &&
      typeof record.upc === "string" &&
      (record.image_url === undefined ||
        (typeof record.image_url === "string" &&
          /^https:\/\/([a-z0-9-]+\.)*kroger\.com(?:[:/]|$)/iu.test(record.image_url))) &&
      (record.price === undefined || typeof record.price === "number") &&
      (record.size === undefined || typeof record.size === "string")
    );
  });
}

function recipeDraft(value: unknown): RecipeDraft | undefined {
  const recipe = recordValue(value);
  if (!recipe || typeof recipe.title !== "string") return undefined;
  const ingredients = Array.isArray(recipe.ingredients)
    ? recipe.ingredients.flatMap((value) => {
        const ingredient = recordValue(value);
        if (!ingredient || typeof ingredient.name !== "string") return [];
        return [
          {
            name: ingredient.name,
            quantity: typeof ingredient.quantity === "string" ? ingredient.quantity : "",
            unit: typeof ingredient.unit === "string" ? ingredient.unit : "",
            note: typeof ingredient.note === "string" ? ingredient.note : "",
          } satisfies RecipeDraftIngredient,
        ];
      })
    : [];
  const steps = stringArray(recipe.steps);
  if (!ingredients.length || !steps.length) return undefined;
  return {
    title: recipe.title,
    description: typeof recipe.description === "string" ? recipe.description : "",
    servings: typeof recipe.servings === "string" ? recipe.servings : "",
    notes: typeof recipe.notes === "string" ? recipe.notes : "",
    ingredients,
    steps,
    tags: stringArray(recipe.tags),
  };
}

export function normalizeGroceryState(value: unknown): DisplayGroceryState {
  const state = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const status = state.status;
  return {
    shopping_list: stringArray(state.shopping_list),
    list_title: typeof state.list_title === "string" ? state.list_title : undefined,
    product_matches: productMatches(state.product_matches),
    cart: cartItems(state.cart),
    shopping_profile: { pantry: pantryItems(recordValue(state.shopping_profile)?.pantry) },
    meal_plan: typeof state.meal_plan === "string" ? state.meal_plan : undefined,
    recipe: recipeDraft(state.recipe),
    weekly_deals: typeof state.weekly_deals === "string" ? state.weekly_deals : undefined,
    notes: typeof state.notes === "string" ? state.notes : undefined,
    status: status === "idle" || status === "planning" || status === "ready" ? status : "idle",
  };
}

export function stabilizeGroceryState(
  previous: DisplayGroceryState,
  next: DisplayGroceryState,
): DisplayGroceryState {
  return previous === next || JSON.stringify(previous) === JSON.stringify(next) ? previous : next;
}

export function cartSubtotal(items: readonly CartItem[]): number {
  return items.reduce((total, item) => total + (item.price ?? 0) * item.quantity, 0);
}

/** The estimate for what "Add to cart" will send: one of each matched product, not the current cart. */
export function matchedSubtotal(matches: readonly ProductMatch[]): number {
  return matches.reduce((total, match) => total + (match.price ?? 0), 0);
}

export function pantryNames(items: readonly ShoppingPantryItem[]): Set<string> {
  return new Set(items.map((item) => item.name.trim().toLocaleLowerCase()));
}

// A plan can contain the same product more than once. Count occurrences within
// each identity so inserting an unrelated item does not change existing keys.
export function keyGroceryRows<T extends { name: string; upc?: string }>(items: T[]) {
  const counts = new Map<string, number>();
  return items.map((item) => {
    const identity = item.upc || item.name;
    const occurrence = counts.get(identity) ?? 0;
    counts.set(identity, occurrence + 1);
    return { ...item, key: JSON.stringify([identity, occurrence]) };
  });
}
