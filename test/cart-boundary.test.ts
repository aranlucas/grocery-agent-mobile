import { expect, test } from "vitest";
import {
  cartSubtotal,
  matchedSubtotal,
  normalizeGroceryState,
  stabilizeGroceryState,
} from "../src/lib/grocery-state";

test.each([null, "3.50", {}, NaN, Infinity])(
  "malformed cart price %j cannot reach currency rendering",
  (price) => {
    const state = normalizeGroceryState({
      cart: [
        { name: "Milk", quantity: 2, price },
        { name: "Eggs", quantity: 1, price: 4.5 },
      ],
    });
    expect(state.cart).toEqual([{ name: "Eggs", quantity: 1, price: 4.5 }]);
  },
);

test("valid priced and unpriced cart items retain quantities and totals", () => {
  const cart = [
    { name: "Milk", quantity: 2, price: 3.5 },
    { name: "Eggs", quantity: 1 },
  ];
  expect(normalizeGroceryState({ cart }).cart).toEqual(cart);
  expect(cartSubtotal(cart)).toBe(7);
});

test("the add-to-cart estimate sums the matched products, not the current cart", () => {
  const matches = [
    { query: "milk", name: "Milk", upc: "1", price: 3.5 },
    { query: "eggs", name: "Eggs", upc: "2" },
    { query: "bread", name: "Bread", upc: "3", price: 2 },
  ];
  expect(matchedSubtotal(matches)).toBe(5.5);
  expect(matchedSubtotal([])).toBe(0);
});

test("a change that only touches fields no screen reads keeps the same display state", () => {
  const raw = { shopping_list: ["Milk"], shopping_profile: { pantry: [], equipment: [] } };
  const before = normalizeGroceryState(raw);
  const after = normalizeGroceryState({
    ...raw,
    shopping_profile: { pantry: [], equipment: [{ name: "Pot", added_at: 1 }] },
    review_summary: "done",
    kroger_connected: true,
  });
  expect(stabilizeGroceryState(before, after)).toBe(before);
  expect(
    stabilizeGroceryState(before, normalizeGroceryState({ ...raw, shopping_list: ["Eggs"] })),
  ).not.toBe(before);
});
