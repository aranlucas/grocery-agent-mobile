# In-store shopping

Take a plan offline and finish the trip after the plan changes.

## Sub-features

Check off, undo, resume, reconcile and finish.

## How to get to it (user POV)

Open Grocery plan → Start shopping. Return via Continue shopping on Home.

## Driving it with Playwright

Preconditions: Doctor passed in this shell. Each run opens a fresh browser.

Tick yogurt offline and undo to restore three items. Tick two items and reopen Home. Resume with one left. Change the plan and check the additions and removals. Tick the remaining items and finish. Continue shopping must disappear.

```sh
drive '
await open("/list", "error");
await btn("Start shopping").click();
await see(txt("3 left to get"));
const check = (name) => p.getByRole("checkbox", { name }).click();
await p.context().setOffline(true);
await see(p.getByText(/Changing the list needs a connection/));
await check(/Greek yogurt/);
await see(txt("Greek yogurt is in the cart"));
await btn("Undo").click();
await see(txt("3 left to get"));
await check(/Chickpeas/);
await check(/Greek yogurt/);
await see(txt("1 left to get"));
await shot("offline");
await p.context().setOffline(false);
await open("/");
await txt("Continue shopping").click();
await see(txt("1 left to get"));
await p.evaluate(() =>
  globalThis.__groceryReview.setPlan(["Greek yogurt", "4 Lemons", "Oat milk"]),
);
await see(txt("Added: Oat milk"));
await see(txt("No longer on the list: Chickpeas"));
await shot("changes");
await btn("Got it").click();
await check(/Lemons/);
await check(/Oat milk/);
await see(txt("Everything’s in the cart"));
await shot("finish");
await btn("Finish shopping").click();
await see(txt("Good meals start here."));
assert.equal(await txt("Continue shopping").count(), 0);
'
```

## Gotchas

The error scenario intentionally disables saved lists. Offline mode applies only to this browser context.
