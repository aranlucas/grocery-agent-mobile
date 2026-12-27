import { expect, test } from "vitest";
import { type FoodGroup, foodGroup } from "@/lib/food-groups";

test.each<[string, FoodGroup]>([
  ["2 lbs Tomatoes", "Produce"],
  ["Jalapeños", "Produce"],
  ["red bell peppers", "Produce"],
  ["1 lb boneless chicken thighs", "Meat & seafood"],
  ["Eggs (1 dozen)", "Dairy & eggs"],
  ["Hamburger buns", "Bakery"],
  // Plurals group like their singular forms.
  ["Cookies", "Snacks & sweets"],
  ["Cookie", "Snacks & sweets"],
  ["Brownies", "Snacks & sweets"],
  ["Cheeses", "Dairy & eggs"],
  ["Cheese", "Dairy & eggs"],
  ["Bay leaves", "Pantry"],
  ["Bay leaf", "Pantry"],
  // The last food word names the item, not the first.
  ["Tomato soup", "Pantry"],
  ["Chicken broth", "Pantry"],
  ["Orange juice", "Drinks"],
  ["Milk chocolate", "Snacks & sweets"],
  ["Butter lettuce", "Produce"],
  // Longer phrases beat the shorter one they end with.
  ["Peanut butter", "Pantry"],
  ["Coconut milk", "Pantry"],
  ["Black pepper", "Pantry"],
  ["Dish soap", "Household"],
  // How food is preserved outranks what it is.
  ["Frozen peas", "Frozen"],
  ["Ice cream", "Frozen"],
  ["1 can diced tomatoes", "Pantry"],
  // Words after the item only describe it.
  ["Tuna in water", "Pantry"],
  ["Lemons, for the dressing", "Produce"],
  // Whole words only: "ham" must not match "graham", nor "ice" match "spice".
  ["Graham flour", "Pantry"],
  ["Birthday card", "Other"],
  ["", "Other"],
])("%s is in %s", (name, group) => {
  expect(foodGroup(name)).toBe(group);
});
