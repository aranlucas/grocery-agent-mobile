import { expect } from "e2e";
import { test as base } from "@e2e-dev/web";

type Scenario = "content" | "disconnected" | "empty" | "error" | "signed-out";

// Real screens in a browser. Only the grocery server, chat and sign-in are sample data.
const test = base.extend<{ show: (path: string, scenario: Scenario) => Promise<void> }>({
  show: async ({ app, browser }, use) => {
    await use(async (path, scenario) => {
      await app.open(path);
      await expect.poll(() => browser.evaluate(() => "__groceryReview" in globalThis)).toBe(true);
      await browser.evaluate((next) => {
        const review = globalThis as unknown as {
          __groceryReview: { scenario(name: string): void };
        };
        review.__groceryReview.scenario(next);
        return null;
      }, scenario);
    });
  },
});

test(
  "content: a saved list opens and accepts a new item",
  { platforms: ["web"] },
  async ({ screen, show }) => {
    await show("/saved-lists", "content");
    await screen.getByText("This week’s groceries").tap();
    await expect(screen.getByText("Chickpeas")).toBeVisible();
    await screen.getByRole("textbox", "Add an item").fill("Oat milk");
    await screen.getByRole("textbox", "Add an item").press("Enter");
    await expect(screen.getByText("Oat milk")).toBeVisible();
    await expect(screen.getByRole("textbox", "Add an item")).toHaveValue("");
  },
);

test(
  "error: a failed first load offers a retry, not an empty list",
  { platforms: ["web"] },
  async ({ screen, show }) => {
    await show("/saved-lists", "error");
    await expect(screen.getByText("Couldn’t load your lists")).toBeVisible();
    await expect(screen.getByRole("button", "Try again")).toBeVisible();
    await expect(screen.getByText("Keep a list for next time")).toBeHidden();
  },
);

test(
  "signed-out: only sign-in shows until the user signs in",
  { platforms: ["web"] },
  async ({ screen, show }) => {
    await show("/", "signed-out");
    const signIn = screen.getByRole("button", "Sign in");
    const home = screen.getByText("Good meals start here.");
    await expect(signIn).toBeVisible();
    await expect(home).toBeHidden();
    await signIn.tap();
    await expect(home).toBeVisible();
    await expect(signIn).toBeHidden();
  },
);

test(
  "pantry: add, change quantity and remove; a failed add keeps the draft",
  { platforms: ["web"] },
  async ({ browser, screen, show }) => {
    await show("/pantry", "content");
    await expect(screen.getByText("Quantity 2.5")).toBeVisible();
    await screen.getByRole("button", "Add one Rice").tap();
    await expect(screen.getByText("Quantity 3.5")).toBeVisible();

    const item = screen.getByRole("textbox", "Olive oil");
    await browser.evaluate(() => {
      const review = globalThis as unknown as { __groceryReview: { failNext(): void } };
      review.__groceryReview.failNext();
      return null;
    });
    await item.fill("Black beans");
    await screen.getByRole("button", "Add to pantry").tap();
    await expect(screen.getByText(/Could not reach Grocery Agent/)).toBeVisible();
    await expect(item).toHaveValue("Black beans");
    await screen.getByRole("button", "Add to pantry").tap();
    await expect(screen.getByRole("button", "Remove Black beans")).toBeVisible();
    await expect(item).toHaveValue("");

    await screen.getByRole("button", "Remove Rice").tap();
    await screen.getByRole("button", { name: "Remove", exact: true }).tap();
    await expect(screen.getByRole("button", "Remove Rice")).toBeHidden();
    await expect(screen.getByRole("button", "Remove Black beans")).toBeVisible();
  },
);

test(
  "pantry: empty and failed loads stay distinct",
  { platforms: ["web"] },
  async ({ screen, show }) => {
    await show("/pantry", "empty");
    await expect(screen.getByText("Your pantry is empty")).toBeVisible();
    await expect(screen.getByRole("button", "Add to pantry")).toBeVisible();
    await show("/pantry", "error");
    await expect(screen.getByText("Couldn’t load your pantry")).toBeVisible();
    await expect(screen.getByText("Your pantry is empty")).toBeHidden();
  },
);

test(
  "disconnected: lists and pantry ask to connect, then load",
  { platforms: ["web"] },
  async ({ screen, show }) => {
    await show("/pantry", "disconnected");
    await expect(screen.getByText("Connect to see your pantry")).toBeVisible();
    await expect(screen.getByText("Your pantry is empty")).toBeHidden();
    await show("/saved-lists", "disconnected");
    await expect(screen.getByText("Connect to see your saved lists")).toBeVisible();
    await screen.getByRole("button", "Connect Kroger").tap();
    await expect(screen.getByText("This week’s groceries")).toBeVisible();
  },
);

test(
  "losing the Kroger connection keeps loaded items on screen",
  { platforms: ["web"] },
  async ({ browser, screen, show }) => {
    await show("/pantry", "content");
    await expect(screen.getByText("Quantity 2.5")).toBeVisible();
    await browser.evaluate(() => {
      const review = globalThis as unknown as { __groceryReview: { loseAccess(): void } };
      review.__groceryReview.loseAccess();
      return null;
    });
    await expect(screen.getByRole("button", "Connect Kroger")).toBeVisible();
    await expect(screen.getByText("Quantity 2.5")).toBeVisible();
  },
);

test(
  "recipes and households say they are unavailable and are not linked from home",
  { platforms: ["web"] },
  async ({ screen, show }) => {
    await show("/saved-recipes", "content");
    await expect(screen.getByText("Saved recipes aren’t available right now")).toBeVisible();
    await show("/households", "content");
    await expect(screen.getByText("Households aren’t available right now")).toBeVisible();
    await screen.getByRole("button", "Go home").tap();
    await expect(screen.getByText("Good meals start here.")).toBeVisible();
    await expect(screen.getByRole("button", /recipes|household/i)).toBeHidden();
  },
);

test(
  "a rename made from an old copy keeps the typed title, loads the latest list, then saves",
  { platforms: ["web"] },
  async ({ browser, screen, show }) => {
    await show("/saved-list?listId=list-1", "content");
    const title = screen.getByRole("textbox").first();
    await expect(title).toHaveValue("This week’s groceries");
    await browser.evaluate(() => {
      const review = globalThis as unknown as {
        __groceryReview: { editElsewhere(id: string): void };
      };
      review.__groceryReview.editElsewhere("list-1");
      return null;
    });
    await title.fill("Weekend supplies");
    await screen.getByRole("button", "Save title").tap();
    await expect(screen.getByText(/This list changed somewhere else/)).toBeVisible();
    await expect(screen.getByText("Paper towels")).toBeVisible();
    await expect(title).toHaveValue("Weekend supplies");
    await screen.getByRole("button", "Save title").tap();
    await expect(screen.getByText("Weekend supplies")).toBeVisible();
    await expect(screen.getByText("Saturday breakfast")).toBeVisible();
  },
);

// "error" fails every saved-list request, as in production: shopping must not need them.
test(
  "shopping: ticks, undo, a restart, a changed list and the finish work without the list API",
  { platforms: ["web"] },
  async ({ app, browser, screen, show }) => {
    await show("/list", "error");
    await screen.getByRole("button", "Start shopping").tap();
    await expect(screen.getByText("3 left to get")).toBeVisible();
    await expect(screen.getByText("Produce")).toBeVisible();
    await expect(screen.getByText("Dairy & eggs")).toBeVisible();

    await browser.setNetwork("offline");
    await expect(screen.getByText(/Changing the list needs a connection/)).toBeVisible();
    await screen.getByRole("checkbox", /Greek yogurt/).tap();
    await expect(screen.getByText("Greek yogurt is in the cart")).toBeVisible();
    await expect(screen.getByRole("checkbox", /Greek yogurt/)).toBeHidden();
    await screen.getByRole("button", "Undo").tap();
    await expect(screen.getByText("3 left to get")).toBeVisible();
    await screen.getByRole("checkbox", /Chickpeas/).tap();
    await screen.getByRole("checkbox", /Greek yogurt/).tap();
    await expect(screen.getByText("1 left to get")).toBeVisible();
    await browser.setNetwork("online");

    await app.open("/");
    await screen.getByText("Continue shopping").tap();
    await expect(screen.getByText("1 left to get")).toBeVisible();
    await browser.evaluate(() => {
      const review = globalThis as unknown as {
        __groceryReview: { setPlan(items: string[]): void };
      };
      review.__groceryReview.setPlan(["Greek yogurt", "4 Lemons", "Oat milk"]);
      return null;
    });
    await expect(screen.getByText("Your list changed")).toBeVisible();
    await expect(screen.getByText("Added: Oat milk")).toBeVisible();
    await expect(screen.getByText("No longer on the list: Chickpeas")).toBeVisible();
    await expect(screen.getByText("Changed: Lemons is now 4 Lemons")).toBeVisible();
    await screen.getByRole("button", "Got it").tap();
    await expect(screen.getByText("Your list changed")).toBeHidden();
    await screen.getByRole("button", "In the cart (2)").tap();
    await expect(screen.getByRole("checkbox", /Chickpeas. No longer on the list/)).toBeVisible();

    await screen.getByRole("checkbox", /Lemons/).tap();
    await screen.getByRole("checkbox", /Oat milk/).tap();
    await expect(screen.getByText("Everything’s in the cart")).toBeVisible();
    await screen.getByRole("button", "Finish shopping").tap();
    await expect(screen.getByText("Continue shopping")).toBeHidden();
  },
);

test(
  "shopping: a substitute for a checked product still needs a shopper's tick",
  { platforms: ["web"] },
  async ({ browser, screen, show }) => {
    await show("/list", "error");
    await screen.getByRole("button", "Start shopping").tap();
    await screen.getByRole("checkbox", /Plain Greek yogurt/).tap();
    await expect(screen.getByText("2 left to get")).toBeVisible();
    await browser.evaluate(() => {
      const review = globalThis as unknown as {
        __groceryReview: {
          setPlan(items: string[], matches: { query: string; name: string; upc: string }[]): void;
        };
      };
      review.__groceryReview.setPlan(
        ["Greek yogurt"],
        [{ query: "Greek yogurt", name: "Vanilla Greek yogurt", upc: "333" }],
      );
      return null;
    });
    await expect(screen.getByText("1 left to get")).toBeVisible();
    await expect(screen.getByText("Added: Greek yogurt (Vanilla Greek yogurt)")).toBeVisible();
    await screen.getByRole("button", "Got it").tap();
    await screen.getByRole("button", "In the cart (1)").tap();
    await expect(
      screen.getByRole("checkbox", /No longer on the list.*Plain Greek yogurt/),
    ).toBeVisible();
    await browser.setNetwork("offline");
    await screen.getByRole("checkbox", /Vanilla Greek yogurt/).tap();
    await expect(screen.getByText("Everything’s in the cart")).toBeVisible();
  },
);

test(
  "pantry: an unbroken name leaves Remove reachable on a narrow screen",
  { platforms: ["web"] },
  async ({ browser, screen, show }) => {
    await browser.setViewport({ width: 320, height: 640 });
    await show("/pantry", "content");
    const name = "W".repeat(200);
    const item = screen.getByRole("textbox", "Olive oil");
    await item.fill(name);
    await item.press("Enter");
    const remove = screen.getByRole("button", `Remove ${name}`);
    await remove.waitFor();
    const fits = await browser.evaluate((label) => {
      const button = document.querySelector(`[aria-label="${label}"]`);
      const rect = button?.getBoundingClientRect();
      return !!rect && rect.left >= 0 && rect.right <= innerWidth;
    }, `Remove ${name}`);
    expect(fits).toBe(true);
    await remove.tap();
    await screen.getByRole("button", { name: "Remove", exact: true }).tap();
    await expect(remove).toBeHidden();
    await expect(screen.getByRole("button", "Remove Rice")).toBeVisible();
  },
);

test(
  "pantry: narrow form shows one field border and a single-line add label",
  { platforms: ["web"] },
  async ({ browser, screen, show }) => {
    await browser.setViewport({ width: 320, height: 640 });
    await show("/pantry", "content");
    await screen.getByRole("button", "Add to pantry").waitFor();
    const layout = await browser.evaluate(() => {
      const item = document.querySelector('input[placeholder="Olive oil"]');
      const label = Array.from(document.querySelectorAll('[role="button"]')).find(
        (button) => button.textContent?.trim() === "Add to pantry",
      );
      if (!item || !label) throw new Error("Missing pantry form");
      const range = document.createRange();
      const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        if (walker.currentNode.textContent === "Add to pantry") {
          range.selectNodeContents(walker.currentNode);
          break;
        }
      }
      let borders = 0;
      for (let el: Element | null = item; el; el = el.parentElement) {
        if (parseFloat(getComputedStyle(el).borderTopWidth) > 0) borders++;
      }
      return {
        borders,
        lines: new Set(Array.from(range.getClientRects(), (rect) => rect.top)).size,
      };
    });
    expect(layout).toEqual({ borders: 1, lines: 1 });
  },
);
