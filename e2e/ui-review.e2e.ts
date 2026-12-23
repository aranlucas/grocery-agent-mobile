import { expect } from "e2e";
import { test as base } from "@e2e-dev/web";

type Scenario = "content" | "error" | "signed-out";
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
