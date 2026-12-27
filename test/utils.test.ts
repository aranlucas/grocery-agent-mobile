import { expect, test } from "vitest";
import { itemsLabel, parseQuantity } from "@/lib/utils";

test.each([
  ["2", 2],
  ["2.5", 2.5],
  ["2,5", 2.5],
  [" 3,25 ", 3.25],
  ["", 0],
  ["1,2,3", NaN],
  ["abc", NaN],
])("parseQuantity(%j) is %j", (text, expected) => {
  expect(parseQuantity(text)).toEqual(expected);
});

test("itemsLabel uses the singular for one item", () => {
  expect(itemsLabel(1)).toBe("1 item");
  expect(itemsLabel(0)).toBe("0 items");
  expect(itemsLabel(3)).toBe("3 items");
});
