import { words } from "@/lib/words";

// Kinds of food, not aisles: a list says nothing about how a shop is laid out.
// Frozen food comes late so it spends the least time in the cart.
const groups = {
  Produce:
    "apple, apricot, artichoke, arugula, asparagus, avocado, banana, basil, beet, bell pepper, berry, blackberry, blueberry, bok choy, broccoli, broccolini, brussels sprout, butternut squash, cabbage, cantaloupe, carrot, cauliflower, celery, chard, cherry, chive, cilantro, clementine, collard, coriander, corn on the cob, cucumber, dill, edamame, eggplant, fennel, fig, fruit, garlic, ginger, grape, grapefruit, green bean, green onion, greens, herb, jalapeno, kale, kiwi, leek, lemon, lemongrass, lettuce, lime, mandarin, mango, melon, mint, mushroom, nectarine, okra, onion, orange, oregano, papaya, parsley, parsnip, pea, peach, pear, pepper, pineapple, plum, pomegranate, potato, pumpkin, radish, raspberry, romaine, rosemary, sage, salad, salad mix, scallion, shallot, snap pea, spinach, spring mix, sprout, squash, strawberry, sweet corn, sweet potato, thyme, tofu, tomatillo, tomato, turnip, vegetable, watermelon, yam, zucchini",
  Bakery:
    "bagel, baguette, bread, brioche, bun, burger bun, ciabatta, croissant, dinner roll, english muffin, flatbread, focaccia, hamburger bun, hot dog bun, muffin, naan, pita, pita bread, roll, sourdough, tortilla, wrap",
  "Meat & seafood":
    "bacon, beef, brisket, chicken, chicken breast, chicken thigh, chicken wing, chorizo, chop, clam, cod, crab, deli meat, duck, fish, fish fillet, flank, ground beef, ground pork, ground turkey, halibut, ham, hot dog, lamb, lobster, meat, meatball, mussel, pepperoni, pork, pork chop, pork shoulder, prosciutto, rib, roast, salami, salmon, sausage, scallop, seafood, shrimp, sirloin, steak, tilapia, trout, turkey, veal",
  "Dairy & eggs":
    "almond milk, brie, butter, buttermilk, cheddar, cheese, coffee creamer, cottage cheese, cream, cream cheese, creamer, creme fraiche, egg, egg white, feta, goat cheese, gouda, greek yogurt, half and half, heavy cream, kefir, mascarpone, milk, mozzarella, oat milk, parmesan, pepper jack, ricotta, sour cream, soy milk, string cheese, swiss, whipped cream, whipping cream, yogurt",
  Pantry:
    "applesauce, baking powder, baking soda, balsamic, barley, bay leaf, bean, black bean, black pepper, bouillon, bread crumb, breadcrumb, broth, brown sugar, bulgur, capers, cereal, chia seed, chickpea, chile flake, chili flake, chili powder, cinnamon, coconut milk, coconut oil, cornmeal, cornstarch, couscous, crouton, cumin, curry paste, curry powder, dressing, extract, farro, flour, garlic powder, garlic salt, granola, gravy, ground cinnamon, ground ginger, ground pepper, harissa, hominy, honey, hot sauce, hummus, italian seasoning, jam, jelly, ketchup, kidney bean, lentil, macaroni, maple syrup, mayo, mayonnaise, miso, molasses, mustard, noodle, nutmeg, oat, oatmeal, oil, olive, olive oil, onion powder, orzo, panko, paprika, pasta, peanut butter, almond butter, penne, pepper flake, pesto, pickle, polenta, puree, quinoa, raisin, ramen, red pepper flake, relish, rice, salsa, salt, salt and pepper, sauce, seasoning, sesame seed, soup, soy sauce, spaghetti, spice, split pea, sriracha, stock, sugar, sunflower seed, syrup, taco shell, tahini, tomato paste, tuna, turmeric, vanilla, vinegar, white pepper, worcestershire, yeast",
  "Snacks & sweets":
    "almond, bar, brownie, cake, candy, cashew, chip, chocolate, chocolate chip, cookie, cracker, dip, fruit snack, granola bar, gum, jerky, marshmallow, nut, peanut, pecan, pistachio, popcorn, potato chip, pretzel, pudding, rice cake, snack, tortilla chip, trail mix, walnut",
  Drinks:
    "beer, cider, club soda, coconut water, coffee, cola, drink, energy drink, juice, kombucha, lemonade, seltzer, soda, sparkling water, sports drink, tea, tonic, water, wine",
  Household:
    "aluminum foil, baby food, baby wipe, battery, bleach, body wash, cat food, cat litter, cleaner, conditioner, deodorant, detergent, diaper, dish soap, dishwasher pod, dog food, floss, foil, formula, freezer bag, garbage bag, light bulb, lotion, napkin, paper plate, paper towel, parchment, parchment paper, pet food, plastic wrap, razor, sandwich bag, shampoo, soap, sponge, sunscreen, tissue, toilet paper, toothbrush, toothpaste, trash bag, vitamin, wipe, ziploc",
  Frozen: "french fry, gelato, ice, ice cream, popsicle, sherbet, sorbet, tater tot, waffle",
} as const;

export type FoodGroup = keyof typeof groups | "Other";
export const FOOD_GROUPS = [...Object.keys(groups), "Other"] as FoodGroup[];

const phrases = new Map<string, FoodGroup>();
for (const [group, names] of Object.entries(groups))
  for (const name of names.split(", ")) phrases.set(words(name).join(" "), group as FoodGroup);
const longest = Math.max(...Array.from(phrases.keys(), (phrase) => phrase.split(" ").length));

// English names put the food last ("tomato soup", "orange juice"), so the last known
// phrase decides, and the longest one ending there ("peanut butter") beats a shorter one.
function lastKnownGroup(name: string[]): FoodGroup | undefined {
  for (let end = name.length; end > 0; end--)
    for (let size = Math.min(longest, end); size > 0; size--) {
      const group = phrases.get(name.slice(end - size, end).join(" "));
      if (group) return group;
    }
  return undefined;
}

export function foodGroup(name: string): FoodGroup {
  const all = words(name);
  // Describing words after the food do not change what it is: "eggs, for the cake".
  const food = words(name.split(/[,(;]|\s[-–—]\s|\b(?:with|for|in)\b/iu)[0] ?? "");
  const group = lastKnownGroup(food) ?? lastKnownGroup(all);
  if (all.includes("frozen")) return "Frozen";
  const preserved = all.some((word) => ["can", "canned", "jar", "jarred", "dried"].includes(word));
  if (preserved && (group === undefined || group === "Produce" || group === "Meat & seafood"))
    return "Pantry";
  return group ?? "Other";
}
