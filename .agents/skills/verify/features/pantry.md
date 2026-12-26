# Pantry

Verify the pantry at phone and tablet widths in both color schemes.

## Sub-features

Validation, keyboard submission, failed saves, duplicates, long names and removal.

## How to get to it (user POV)

Open Pantry from Home. Scroll past the stock to the Item and Quantity fields.

## Driving it with Playwright

Preconditions: Doctor passed in this shell. Each run opens a fresh browser.

Check the loading bars, empty message and retry prompt. Tab from Item to Quantity. Submit a blank name and zero to see both errors. Submit Black beans with Enter and fail once. Check the draft, retry and add again to see one row with quantity two. Add 200 W characters. Check the entire Remove control fits, press it and confirm. Three items should remain.

```sh
drive '
await open("/pantry", "loading");
await p.getByRole("progressbar", { name: "Loading pantry" }).waitFor();
await shot("loading");
await open("/pantry", "empty");
await see(txt("Your pantry is empty"));
await open("/pantry", "error");
await see(txt("Couldn’t load your pantry"));
await see(btn("Try again"));
for (const [width, colorScheme] of [
  [320, "light"],
  [320, "dark"],
  [768, "dark"],
  [390, "light"],
]) {
  await p.setViewportSize({ width, height: 700 });
  await p.emulateMedia({ colorScheme: "light" });
  await open("/pantry");
  await see(txt("Quantity 2.5"));
  await p.emulateMedia({ colorScheme });
  const item = box("Olive oil"),
    qty = box("1"),
    add = btn("Add to pantry"),
    name = "W".repeat(200);
  await item.focus();
  await item.press("Tab");
  assert(await qty.evaluate((el) => el === document.activeElement));
  await item.fill(" ");
  await qty.fill("0");
  await add.click();
  await see(txt("Enter an item name."));
  await see(txt("Enter a number from 1 to 999."));
  await qty.fill("1");
  await item.fill("Black beans");
  await p.evaluate(() => globalThis.__groceryReview.failNext());
  await item.press("Enter");
  await see(p.getByText(/Could not reach Grocery Agent/));
  assert.equal(await item.inputValue(), "Black beans");
  await shot("failed-" + width + colorScheme);
  await add.click();
  await see(txt("Black beans"));
  assert.equal((await state()).pantry.filter((i) => i.name === "Black beans").length, 1);
  await item.fill("Black beans");
  await item.press("Enter");
  await see(txt("Quantity 2"));
  assert.equal(await txt("Black beans").count(), 1);
  await item.fill(name);
  await item.press("Enter");
  await see(txt(name));
  const remove = btn("Remove " + name);
  const rect = await remove.boundingBox();
  console.log(rect);
  assert(rect.x >= 0 && rect.x + rect.width <= width);
  await remove.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await shot("long-" + width + colorScheme);
  await remove.click();
  await btn("Remove").click();
  await remove.waitFor({ state: "hidden" });
  assert.equal((await state()).pantry.length, 3);
  await add.scrollIntoViewIfNeeded();
  await item.click();
  await item.press("Tab");
  assert(await qty.evaluate((el) => el === document.activeElement));
  await shot("form-" + width + colorScheme);
}
'
```

## Gotchas

Inspect each form screenshot for a single border, clear keyboard focus and one line of button text. Browser focus does not exercise a native software keyboard.
