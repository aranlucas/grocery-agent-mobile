# Saved lists

Save an item by keyboard and resolve a conflicting title edit.

## Sub-features

First-load failure, empty state, add and rename.

## How to get to it (user POV)

Open Saved lists → This week’s groceries.

## Driving it with Playwright

Preconditions: Doctor passed in this shell. Each run opens a fresh browser.

Compare the retry and empty screens. Press Enter to add Oat milk once. Simulate an outside edit and save Weekend supplies. Check for Paper towels and the retained title. Save again to see the new title in the list index.

```sh
drive '
await open("/saved-lists", "error");
await see(txt("Couldn’t load your lists"));
await see(btn("Try again"));
await open("/saved-lists", "empty");
await see(txt("Keep a list for next time"));
await open("/saved-lists");
await txt("This week’s groceries").click();
await see(txt("Chickpeas"));
const item = box("Add an item");
await item.fill("Oat milk");
await item.press("Enter");
await see(txt("Oat milk"));
assert.equal((await state()).lists[0].items.filter((i) => i.name === "Oat milk").length, 1);
await shot("saved");
const title = p.getByRole("textbox").first();
await p.evaluate(() => globalThis.__groceryReview.editElsewhere("list-1"));
await title.fill("Weekend supplies");
await btn("Save title").click();
await see(p.getByText(/This list changed somewhere else/));
await see(txt("Paper towels"));
assert.equal(await title.inputValue(), "Weekend supplies");
await shot("conflict");
await btn("Save title").click();
await see(txt("Weekend supplies"));
await see(txt("Saturday breakfast"));
assert.equal((await state()).lists[0].title, "Weekend supplies");
'
```

## Gotchas

A full page load resets the sample lists. Verify the write in the same page.
