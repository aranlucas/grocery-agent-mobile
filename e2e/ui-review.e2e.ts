import { expect } from "e2e";
import { test as base } from "@e2e-dev/web";

type Scenario = "content" | "empty" | "error" | "signed-out";
const sharedList = "/shared-list?householdId=home-1&householdName=Maple%20House";

// Real screens in a browser. Only the gateway, chat and sign-in are sample data.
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
  "content: a household list loads and accepts a new item",
  { platforms: ["web"] },
  async ({ screen, show }) => {
    await show(sharedList, "content");
    await expect(screen.getByText("Saturday breakfast").first()).toBeVisible();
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
    await show(sharedList, "error");
    await expect(screen.getByText("Couldn’t load shared lists")).toBeVisible();
    await expect(screen.getByRole("button", "Try again")).toBeVisible();
    await expect(screen.getByText("Start a shared list")).toBeHidden();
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
