import { afterAll, beforeAll, expect } from "e2e";
import { test } from "@e2e-dev/mobile";
import { startGroceryMcpServer } from "../test/helpers/grocery-mcp-server";

// The real saved-list screen, RHF, Query and MCP client in a release Hermes build. Only the
// signed-in identity and the server are controlled. No external accounts or production writes.
let server: Awaited<ReturnType<typeof startGroceryMcpServer>>;
const confirmOats = Promise.withResolvers<void>();
const failFirstSave = Promise.withResolvers<void>();
let edits = 0;

beforeAll(async () => {
  server = await startGroceryMcpServer(8855);
  server.state.tokens = new Set(["fixture-token"]);
  server.state.lists.push({
    id: "fixture",
    name: "Weekly groceries",
    version: 1,
    items: [],
    updatedAt: new Date().toISOString(),
  });
  server.state.intercept = async (tool) => {
    if (tool !== "update_shopping_list") return undefined;
    edits++;
    if (edits === 1) {
      // Held until the test has seen the locked input.
      await failFirstSave.promise;
      return {
        content: [{ type: "text", text: "Storage failed." }],
        isError: true,
        structuredContent: { error: { code: "STORAGE_ERROR", message: "Storage failed." } },
      };
    }
    if (edits === 4) await confirmOats.promise;
    return undefined;
  };
});
afterAll(() => server.close());

const savedNames = () => server.state.lists[0].items.map((item) => item.productName);

test("failed save retains the draft; retry persists it and items survive reopening", async ({
  app,
  screen,
  device,
}) => {
  await device.setAppearance("dark");
  await app.open();
  const openFixtureList = screen.getByRole("button", "Open fixture list");
  const systemUiAnr = screen.getByText("System UI isn't responding");
  // A cold emulator can put the System UI dialog over the fixture's home screen.
  await openFixtureList.or(systemUiAnr).first().waitFor({ state: "visible" });
  if (await systemUiAnr.isVisible()) {
    await device.alert("dismiss");
  }
  await openFixtureList.tap();
  const title = screen.getByLabel("Grocery list title");
  const saveTitle = screen.getByRole("button", "Save list title");
  await expect(title).toHaveValue("Weekly groceries");
  await title.fill("Weekend supplies");
  await saveTitle.tap();
  try {
    await expect(title).toBeDisabled();
  } finally {
    failFirstSave.resolve();
  }
  await expect(screen.getByText("The list request failed. Try again.")).toBeVisible();
  await expect(title).toHaveValue("Weekend supplies");
  await expect(title).toBeEnabled();
  expect(server.state.lists[0].name).toBe("Weekly groceries");
  await saveTitle.tap();
  await expect(openFixtureList).toBeVisible();
  await openFixtureList.tap();
  await expect(title).toHaveValue("Weekend supplies");

  const item = screen.getByLabel("New grocery item");
  const add = screen.getByRole("button", "Add grocery item");
  await item.fill("Milk");
  await add.tap();
  await expect(screen.getByText("Milk")).toBeVisible();
  await expect(item).toHaveValue("");
  await device.dismissKeyboard();
  await device.back();
  await openFixtureList.tap();
  await expect(screen.getByText("Milk")).toBeVisible();
  expect(edits).toBe(3);
  expect(savedNames()).toEqual(["Milk"]);

  // Hold the response until a fresh screen has read the still-pending edit.
  try {
    await item.fill("Oats");
    await add.tap();
    await expect(item).toBeDisabled();
    await device.dismissKeyboard();
    await device.back();
    await openFixtureList.tap();
    await expect(screen.getByText("Milk")).toBeVisible();
    await expect(
      screen.getByText("Saving changes. The list shows your last confirmed changes."),
    ).toBeVisible();
    await expect(title).toBeDisabled();
    await expect(item).toBeDisabled();
  } finally {
    confirmOats.resolve();
  }
  await expect(screen.getByText("Oats")).toBeVisible();
  await expect(title).toBeEnabled();
  expect(edits).toBe(4);
  expect(savedNames()).toEqual(["Milk", "Oats"]);
});
