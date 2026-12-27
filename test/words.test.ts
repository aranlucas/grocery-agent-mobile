import { expect, test } from "vitest";
import { words } from "@/lib/words";

test.each([
  ["cookies", "cookie"],
  ["brownies", "brownie"],
  ["cheeses", "cheese"],
  ["bay leaves", "bay leaf"],
  ["tomatoes", "tomato"],
  ["berries", "berry"],
  ["peaches", "peach"],
])("%j and %j compare as the same words", (plural, single) => {
  expect(words(plural)).toEqual(words(single));
});
