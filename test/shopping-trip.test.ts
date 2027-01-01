import { expect, test } from "vitest";
import {
  checkItem,
  dismissChanges,
  followList,
  hasChanges,
  parseTrip,
  planList,
  type ShoppingTrip,
  startTrip,
  tripProgress,
} from "@/lib/shopping-trip";

const plan = (names: string[], matches: { query: string; name: string; upc: string }[] = []) =>
  planList({ list_title: "Dinners", shopping_list: names, product_matches: matches }, "chat-1");
const tick = (trip: ShoppingTrip, name: string) =>
  checkItem(trip, trip.items.find((item) => item.name === name)!.id, true);
const names = (items: { name: string }[]) => items.map((item) => item.name);

test("a plan becomes a list with its matched product and pantry hints", () => {
  const list = planList(
    {
      list_title: " Easy dinners ",
      shopping_list: ["Chickpeas", " ", "Rice"],
      product_matches: [
        { query: "chickpeas ", name: "Kroger Chickpeas", upc: "111", size: "15 oz" },
      ],
      shopping_profile: {
        pantry: [{ name: "rice", quantity: 1, added_at: 1 }],
      },
    },
    "chat-1",
  );
  expect(list.title).toBe("Easy dinners");
  expect(list.items).toEqual([
    { name: "Chickpeas", detail: "Kroger Chickpeas · 15 oz", upc: "111" },
    { name: "Rice", detail: "Already in pantry", upc: undefined },
  ]);
});

test("a changed list keeps ticks, adds new items and reports every difference", () => {
  const before = tick(
    tick(startTrip(plan(["2 onions", "Milk", "Eggs", "Bread"])), "2 onions"),
    "Milk",
  );
  const after = followList(before, plan(["Oats", "3 Onions", "Eggs"]));

  expect(names(tripProgress(after).toGet)).toEqual(["Oats", "Eggs"]);
  // Milk left the list but is physically in the cart, so its tick stays visible.
  expect(tripProgress(after).inCart).toMatchObject([
    { name: "3 Onions", offList: false },
    { name: "Milk", offList: true },
  ]);
  expect(after.changes).toMatchObject({
    added: ["Oats"],
    removed: ["Milk", "Bread"],
    reworded: [{ from: "2 onions", to: "3 Onions" }],
  });
  expect(hasChanges(dismissChanges(after))).toBe(false);
});

test("a tick follows a product match when the wording changes", () => {
  const before = tick(
    startTrip(plan(["Yogurt"], [{ query: "Yogurt", name: "Plain Greek", upc: "222" }])),
    "Yogurt",
  );
  const after = followList(
    before,
    plan(["Greek style tub"], [{ query: "Greek style tub", name: "Plain Greek", upc: "222" }]),
  );
  expect(names(tripProgress(after).inCart)).toEqual(["Greek style tub"]);
  expect(tripProgress(after).toGet).toEqual([]);
});

test.each(["Yogurt", "2 yogurts"])(
  "a different product for %s needs its own tick, even after reopening the shop",
  (query) => {
    const original = plan(["Yogurt"], [{ query: "Yogurt", name: "Plain yogurt", upc: "111" }]);
    const substitute = plan([query], [{ query, name: "Vanilla yogurt", upc: "222" }]);
    const before = tick(startTrip(original), "Yogurt");
    const after = followList(before, substitute);
    const reopened = parseTrip(JSON.stringify(after))!;

    expect(tripProgress(reopened).toGet).toMatchObject([{ name: query, upc: "222" }]);
    expect(tripProgress(reopened).inCart).toEqual([{ ...before.items[0], offList: true }]);
    expect(followList(reopened, substitute)).toEqual(reopened);

    const restored = followList(reopened, original);
    expect(tripProgress(restored).inCart).toEqual(before.items);
    expect(tripProgress(restored).toGet).toEqual([]);
    expect(hasChanges(restored)).toBe(false);
  },
);

test("the change notice distinguishes identical names and sizes by product code", () => {
  const milk = (upc: string) => plan(["Milk"], [{ query: "Milk", name: "Milk", upc }]);
  const after = followList(startTrip(milk("111")), milk("222"));
  expect(after.changes).toEqual({
    added: ["Milk (UPC 222)"],
    removed: ["Milk (UPC 111)"],
    reworded: [],
  });
});

test("a first product match for a checked item keeps its tick", () => {
  const before = tick(startTrip(plan(["Yogurt"])), "Yogurt");
  const after = followList(
    before,
    plan(["Yogurt"], [{ query: "Yogurt", name: "Plain yogurt", upc: "111" }]),
  );
  expect(tripProgress(after).inCart).toMatchObject([{ upc: "111" }]);
  expect(hasChanges(after)).toBe(false);
});

test("ticking one of two identical entries leaves the other to get", () => {
  const before = tick(startTrip(plan(["Milk", "Milk"])), "Milk");
  const after = followList(before, plan(["Bread", "Milk", "Milk"]));
  expect(names(tripProgress(after).toGet)).toEqual(["Bread", "Milk"]);
  expect(names(tripProgress(after).inCart)).toEqual(["Milk"]);
});

test("an unrelated chat, a cleared plan or an equal list changes nothing", () => {
  const trip = tick(startTrip(plan(["Milk", "Eggs"])), "Milk");
  expect(followList(trip, { ...plan(["Bread"]), source: "plan:chat-2" })).toBe(trip);
  expect(followList(trip, plan([]))).toBe(trip);
  expect(followList(trip, plan(["Milk", "Eggs"]))).toBe(trip);
  // New order alone is followed without alarming the shopper.
  expect(hasChanges(followList(trip, plan(["Eggs", "Milk"])))).toBe(false);
});

test("an item removed and put back is not reported, and keeps its tick", () => {
  const trip = tick(startTrip(plan(["Milk", "Eggs"])), "Milk");
  const removed = followList(trip, plan(["Eggs"]));
  expect(removed.changes.removed).toEqual(["Milk"]);
  const restored = followList(removed, plan(["Milk", "Eggs"]));
  expect(names(tripProgress(restored).inCart)).toEqual(["Milk"]);
  expect(restored.changes.removed).toEqual([]);
});

test("an amount changed and changed back is not reported", () => {
  const trip = startTrip(plan(["2 onions"]));
  const changed = followList(trip, plan(["3 onions"]));
  // A second unseen change is still compared with what the shopper last saw.
  expect(followList(changed, plan(["4 onions"])).changes.reworded).toMatchObject([
    { from: "2 onions", to: "4 onions" },
  ]);
  const restored = followList(changed, plan(["2 onions"]));
  expect(names(restored.items)).toEqual(["2 onions"]);
  expect(hasChanges(restored)).toBe(false);
});

test("unticking an item that left the list takes it out of the shop", () => {
  const trip = followList(tick(startTrip(plan(["Milk", "Eggs"])), "Milk"), plan(["Eggs"]));
  const milk = trip.items.find((item) => item.name === "Milk")!;
  expect(names(tripProgress(checkItem(trip, milk.id, false)).toGet)).toEqual(["Eggs"]);
});

test("a stored shop with an unknown shape is not opened", () => {
  const trip = startTrip(plan(["Milk"]));
  expect(parseTrip(JSON.stringify(trip))).toEqual(trip);
  expect(parseTrip('{"items":[{"name":"Milk"}]}')).toBeNull();
  expect(parseTrip("{broken")).toBeNull();
  expect(parseTrip(null)).toBeNull();
});
