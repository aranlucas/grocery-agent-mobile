import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createGroceryApi } from "../src/lib/grocery-api";
import { startGroceryMcpServer } from "./helpers/grocery-mcp-server";

// The app's client talks to a local server over HTTP with the real protocol.
let server: Awaited<ReturnType<typeof startGroceryMcpServer>>;
beforeEach(async () => {
  server = await startGroceryMcpServer();
});
afterEach(() => server.close());

function connect(options: Partial<Parameters<typeof createGroceryApi>[0]> = {}) {
  return createGroceryApi({
    url: server.url,
    getToken: async () => "token",
    onRejected: async () => {},
    ...options,
  });
}

test("a list can be created, read, checked, extended and trimmed", async () => {
  const formats = new Set<string | null>();
  const api = connect({
    fetcher: async (input, init) => {
      const response = await fetch(input, init);
      formats.add(response.headers.get("Content-Type"));
      return response;
    },
  });
  const created = await api.createList("Weekly", undefined, [
    { name: "Milk", quantity: "2" },
    // The planner passes the matched package size, which the server cannot store as a count.
    { name: "Chickpeas", quantity: "15 oz" },
  ]);
  expect(created).toMatchObject({
    title: "Weekly",
    items: [
      { name: "Milk", quantity: 2, checked: false },
      { name: "Chickpeas", quantity: 1, notes: "15 oz", checked: false },
    ],
  });
  const [milk, chickpeas] = created.items;

  const added = await api.addItems(created.id, [{ name: "Oats" }]);
  expect(added.items.map((item) => item.name)).toEqual(["Milk", "Chickpeas", "Oats"]);
  const checked = await api.updateItem(created.id, milk.id, { checked: true }, added.version);
  expect(checked.items.map((item) => item.checked)).toEqual([true, false, false]);
  await api.deleteItem(created.id, chickpeas.id, checked.version);

  // Another device sees the same list.
  expect((await connect().getList(created.id)).items).toMatchObject([
    { name: "Milk", checked: true },
    { name: "Oats", checked: false },
  ]);
  const [summary] = await connect().listLists();
  expect(summary).toMatchObject({ id: created.id, title: "Weekly" });
  expect(Math.abs(summary.updated_at - Date.now())).toBeLessThan(60_000);
  expect([...formats].sort()).toEqual(["application/json", "text/event-stream"]);
});

test("a long plan is saved whole, or not at all", async () => {
  const api = connect();
  const items = Array.from({ length: 95 }, (_, index) => ({ name: `Item ${index}` }));
  const saved = await api.createList("Party", undefined, items);
  expect(saved.items.map((item) => item.name)).toEqual(items.map((item) => item.name));

  server.state.intercept = (tool) =>
    tool === "update_shopping_list" ? { content: [], isError: true } : undefined;
  await expect(api.createList("Second", undefined, items)).rejects.toThrow("Try again");
  expect(server.state.lists.map((list) => list.name)).toEqual(["Party"]);
});

test("an edit made from an old copy of the list is refused, and nothing is overwritten", async () => {
  const [mine, theirs] = [connect(), connect()];
  const old = await mine.createList("Weekly", undefined, [{ name: "Milk" }, { name: "Oats" }]);
  const [milk, oats] = old.items;
  const renamed = await theirs.renameList(old.id, "Party", old.version);
  expect(renamed.title).toBe("Party");
  const theirList = await theirs.updateItem(old.id, milk.id, { checked: true }, renamed.version);

  await expect(mine.renameList(old.id, "Weekend", old.version)).rejects.toMatchObject({
    kind: "stale",
    message: "This list changed somewhere else. Check the latest version, then try again.",
  });
  await expect(mine.deleteItem(old.id, milk.id, old.version)).rejects.toMatchObject({
    kind: "stale",
  });
  expect(await mine.getList(old.id)).toEqual(theirList);

  // Changes to other items do not get in the way, and the latest version is accepted.
  await mine.updateItem(old.id, oats.id, { checked: true }, old.version);
  const latest = await mine.getList(old.id);
  expect((await mine.renameList(old.id, "Weekend", latest.version)).title).toBe("Weekend");
});

test("pantry edits change one item and return the whole pantry", async () => {
  const api = connect();
  await api.addPantryItem("Rice", 2);
  await api.addPantryItem("Beans", 1);
  expect(await api.setPantryQuantity("Rice", 3)).toEqual([
    { name: "Beans", quantity: 1 },
    { name: "Rice", quantity: 3 },
  ]);
  await api.setPantryQuantity("Rice", 1);
  expect(await api.listPantry()).toEqual([
    { name: "Beans", quantity: 1 },
    { name: "Rice", quantity: 1 },
  ]);
  expect(await api.removePantryItem("Rice")).toEqual([{ name: "Beans", quantity: 1 }]);
});

test("a refused token is replaced once, and the edit is applied once", async () => {
  server.state.tokens = new Set(["fresh"]);
  const getToken = vi.fn(async (rejected?: string) => (rejected ? "fresh" : "stale"));
  const onRejected = vi.fn(async () => {});
  const api = connect({ getToken, onRejected });
  await api.addPantryItem("Rice", 1);
  expect(server.state.pantry).toMatchObject([{ productName: "Rice", quantity: 1 }]);
  expect(getToken).toHaveBeenCalledWith("stale");
  expect(onRejected).not.toHaveBeenCalled();
});

test.each([
  ["no grant", null, 0],
  ["a grant the server refuses", "refused", 1],
])("%s asks the shopper to connect", async (_, token, rejections) => {
  const onRejected = vi.fn(async () => {});
  const api = connect({ getToken: async () => token, onRejected });
  await expect(api.listLists()).rejects.toMatchObject({ kind: "connect" });
  expect(onRejected).toHaveBeenCalledTimes(rejections);
});

test("network failures read as offline, and the next try works", async () => {
  const offline = connect({
    getToken: async () => {
      throw new Error("token endpoint unreachable");
    },
  });
  await expect(offline.listPantry()).rejects.toMatchObject({ kind: "offline" });

  const api = connect();
  server.state.onRequest = (response) => Boolean(response.destroy());
  await expect(api.listPantry()).rejects.toMatchObject({ kind: "offline" });
  server.state.onRequest = undefined;
  expect(await api.listPantry()).toEqual([]);
  server.state.onRequest = (response) => Boolean(response.destroy());
  await expect(api.addPantryItem("Rice", 1)).rejects.toMatchObject({ kind: "offline" });
});

test("server failures use words for a shopper, not for a model", async () => {
  const api = connect();
  await expect(api.getList("gone")).rejects.toMatchObject({
    kind: "not_found",
    message: "That list could not be found. It may have been deleted.",
  });
  await expect(api.addPantryItem("Rice", 0)).rejects.toMatchObject({ kind: "invalid" });
  server.state.onRequest = (response) => Boolean(response.writeHead(503).end("{}"));
  await expect(api.listLists()).rejects.toMatchObject({ kind: "failed" });
});

test("a result with an unexpected shape is an error, not an empty screen", async () => {
  const api = connect();
  server.state.intercept = () => ({ content: [], structuredContent: { lists: [{ id: 1 }] } });
  await expect(api.listLists()).rejects.toMatchObject({ kind: "failed" });
  server.state.intercept = () => ({ content: [] });
  await expect(api.listPantry()).rejects.toMatchObject({ kind: "failed" });
});
