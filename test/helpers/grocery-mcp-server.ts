import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { toNodeHandler } from "@modelcontextprotocol/node";
import {
  createMcpHandler,
  ProtocolError,
  ProtocolErrorCode,
  Server,
  type CallToolResult,
} from "@modelcontextprotocol/server";
import { z } from "zod";

// A local stand-in for aranlucas/grocery-shopping-mcp. The protocol is the real one, served by
// the official SDK; the inputs, limits, results and errors are copied from its tools.
const name = z.string().trim().min(1).max(200);
const newItem = z.strictObject({
  productName: name,
  quantity: z.coerce.number().gt(0).max(999).default(1),
  notes: z.string().max(500).optional(),
});
const change = z.strictObject({ itemId: z.string().min(1), checked: z.boolean().optional() });

type Item = {
  id: string;
  productName: string;
  quantity: number;
  notes?: string;
  checked: boolean;
  /** List version that last changed this item. */
  changedInVersion?: number;
};
type List = { id: string; name: string; items: Item[]; version: number; updatedAt: string };
type PantryItem = { productName: string; quantity: number; addedAt: string; expiresAt?: string };

export async function startGroceryMcpServer(port = 0) {
  const state = {
    lists: [] as List[],
    pantry: [] as PantryItem[],
    tokens: new Set(["token"]),
    calls: [] as { tool: string; args: Record<string, unknown> }[],
    /** Runs before a tool; a result replaces the tool's own. */
    intercept: undefined as
      | ((tool: string) => CallToolResult | undefined | Promise<CallToolResult | undefined>)
      | undefined,
    /** Answers a request before it reaches MCP. Return true when it did. */
    onRequest: undefined as ((response: ServerResponse) => boolean) | undefined,
  };
  let ids = 0;
  const view = (structuredContent: Record<string, unknown>): CallToolResult => ({
    content: [{ type: "text", text: "Text for the model, not for the app." }],
    structuredContent,
  });
  const failure = (code: string, message: string): CallToolResult => ({
    content: [{ type: "text", text: message }],
    isError: true,
    structuredContent: { error: { code, message, recovery: "correct_input" } },
  });
  const missing = (id: string) =>
    failure("NOT_FOUND", `No list with listId=${id}. Call get_shopping_list with no listId.`);
  const listView = (list: List) =>
    view({
      listId: list.id,
      name: list.name,
      version: list.version,
      updatedAt: list.updatedAt,
      items: list.items.map(({ changedInVersion: _, ...item }) => item),
    });
  const listsView = () =>
    view({
      lists: state.lists.map(({ id, name, items, version, updatedAt }) => ({
        id,
        name,
        itemCount: items.length,
        version,
        updatedAt,
      })),
    });
  const toItems = (items: z.infer<typeof newItem>[]) =>
    items.map((item) => ({ ...item, id: `item_${++ids}`, checked: false }));

  const tools = new Map<string, (args: unknown) => CallToolResult | Promise<CallToolResult>>();
  function tool<S extends z.ZodType>(
    toolName: string,
    inputSchema: S,
    run: (args: z.infer<S>) => CallToolResult,
  ) {
    tools.set(toolName, async (args) => {
      const parsed = inputSchema.safeParse(args);
      if (!parsed.success)
        return {
          content: [{ type: "text", text: parsed.error.message }],
          isError: true,
          _meta: { "website.effect/toolError": { kind: "invalidInput" } },
        };
      state.calls.push({ tool: toolName, args: args as Record<string, unknown> });
      return (await state.intercept?.(toolName)) ?? run(parsed.data);
    });
  }

  tool("get_shopping_list", z.object({ listId: z.string().min(1).optional() }), ({ listId }) => {
    if (!listId) return listsView();
    const list = state.lists.find((entry) => entry.id === listId);
    return list ? listView(list) : missing(listId);
  });
  tool(
    "create_shopping_list",
    z.object({ name: z.string().min(1).max(200), items: z.array(newItem).min(1).max(40) }),
    (input) => {
      const list = {
        id: `list_${++ids}`,
        name: input.name,
        items: toItems(input.items),
        version: 1,
        updatedAt: new Date().toISOString(),
      };
      state.lists.unshift(list);
      return listView(list);
    },
  );
  tool(
    "update_shopping_list",
    z.object({
      listId: z.string().min(1),
      expectedVersion: z.number().int().positive().optional(),
      name: name.optional(),
      add: z.array(newItem).min(1).max(40).optional(),
      change: z.array(change).min(1).max(100).optional(),
      remove: z.array(z.string().min(1)).min(1).max(100).optional(),
    }),
    (input) => {
      const list = state.lists.find((entry) => entry.id === input.listId);
      if (!list) return missing(input.listId);
      const known = new Set(list.items.map((item) => item.id));
      const unknown = [
        ...(input.remove ?? []),
        ...(input.change ?? []).map((entry) => entry.itemId),
      ].find((id) => !known.has(id));
      if (unknown) return failure("NOT_FOUND", `No item "${unknown}" on listId=${list.id}.`);
      const version = list.version + 1;
      const changes = (item: Item) => {
        const checked = input.change?.find((entry) => entry.itemId === item.id)?.checked;
        return checked !== undefined && checked !== item.checked;
      };
      // Only what this edit touches can be stale; repeating a saved change is not a conflict.
      const touched = list.items.filter((item) => input.remove?.includes(item.id) || changes(item));
      const renames = input.name !== undefined && input.name !== list.name;
      const latest = Math.max(
        renames ? list.version : 0,
        ...touched.map((item) => item.changedInVersion ?? 0),
      );
      if (input.expectedVersion !== undefined && latest > input.expectedVersion)
        return failure("VERSION_CONFLICT", "Changed since; nothing was saved.");
      list.items = list.items
        .filter((item) => !input.remove?.includes(item.id))
        .map((item) =>
          changes(item) ? { ...item, checked: !item.checked, changedInVersion: version } : item,
        );
      list.items.push(...toItems(input.add ?? []));
      list.name = input.name ?? list.name;
      list.version = version;
      list.updatedAt = new Date().toISOString();
      return listView(list);
    },
  );
  tool("delete_shopping_list", z.object({ listId: z.string().min(1) }), ({ listId }) => {
    if (!state.lists.some((entry) => entry.id === listId)) return missing(listId);
    state.lists = state.lists.filter((entry) => entry.id !== listId);
    return listsView();
  });
  tool("get_shopping_profile", z.object({}), () =>
    view({
      preferredStore: null,
      pantry: state.pantry.map(({ productName, quantity, expiresAt }) => ({
        name: productName,
        quantity,
        expiresAt,
        expiry: "unknown",
      })),
      equipment: [],
      frequentlyPurchased: [],
      restock: [],
    }),
  );
  const amount = z.coerce.number().min(1).max(999);
  tool(
    "update_inventory",
    z.object({
      pantry: z.object({
        add: z
          .array(z.object({ name, quantity: amount.default(1) }))
          .min(1)
          .optional(),
        set: z
          .array(z.object({ name, quantity: z.coerce.number().min(0).max(999) }))
          .min(1)
          .optional(),
        remove: z
          .array(z.object({ name, quantity: amount.optional() }))
          .min(1)
          .optional(),
      }),
    }),
    ({ pantry }) => {
      const find = (wanted: string) =>
        state.pantry.find((item) => item.productName.toLowerCase() === wanted.toLowerCase());
      for (const item of pantry.set ?? []) {
        const saved = find(item.name);
        if (saved) saved.quantity = item.quantity;
        else
          state.pantry.push({
            productName: item.name,
            quantity: item.quantity,
            addedAt: new Date().toISOString(),
          });
      }
      for (const item of pantry.add ?? []) {
        const saved = find(item.name);
        if (saved) saved.quantity += item.quantity;
        else
          state.pantry.push({
            productName: item.name,
            quantity: item.quantity,
            addedAt: new Date().toISOString(),
          });
      }
      for (const item of pantry.remove ?? []) {
        const saved = find(item.name);
        if (saved) saved.quantity -= item.quantity ?? saved.quantity;
      }
      state.pantry = state.pantry.filter((item) => item.quantity > 0);
      return view({ items: state.pantry, actionDetail: "Updated." });
    },
  );

  function createTools() {
    const mcp = new Server(
      { name: "grocery-fake", version: "1.0.0" },
      { capabilities: { tools: {} } },
    );
    mcp.setRequestHandler("tools/call", ({ params }) => {
      const run = tools.get(params.name);
      if (!run) throw new ProtocolError(ProtocolErrorCode.InvalidParams, "Unknown tool");
      return run(params.arguments ?? {});
    });
    return mcp;
  }

  // The server answers in JSON, or as an event stream when a tool reports progress. Alternate, so
  // every journey through this server reads both. Like the real one, it has no 2025 handshake.
  const handlers = (["json", "sse"] as const).map((responseMode) =>
    toNodeHandler(createMcpHandler(createTools, { responseMode, legacy: "reject" })),
  );
  let turn = 0;
  const server = createServer((request: IncomingMessage, response: ServerResponse) => {
    if (state.onRequest?.(response)) return;
    if (request.url !== "/mcp" || request.method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    const { authorization } = request.headers;
    if (!state.tokens.has(authorization?.replace(/^Bearer /u, "") ?? "")) {
      response
        .writeHead(401, {
          "Content-Type": "application/json",
          "WWW-Authenticate": 'Bearer error="invalid_token", scope="mcp:tools"',
        })
        .end('{"jsonrpc":"2.0","error":{"code":-32000,"message":"token expired"},"id":null}');
      return;
    }
    void handlers[turn++ % 2](request, response);
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return {
    state,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`,
    async close() {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}
