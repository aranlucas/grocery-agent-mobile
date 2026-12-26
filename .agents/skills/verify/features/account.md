# Account and access

Check the signed-out gate, reconnection and local report validation.

## Sub-features

Sign in, connect, lose access after loading, report a problem and check unavailable links.

## How to get to it (user POV)

Sign in from Home. Open Pantry, then Account → Report a problem.

## Driving it with Playwright

Preconditions: Doctor passed in this shell. Each run opens a fresh browser.

Sign in to see the home greeting. Connect to see Rice. Drop access and check that Rice stays beside Connect Kroger. Type Oops to see the minimum length error. Both disabled routes must offer a way home.

```sh
drive '
await open("/", "signed-out");
await btn("Sign in").click();
await see(txt("Good meals start here."));
await shot("home");
await open("/pantry", "disconnected");
await see(txt("Connect to see your pantry"));
await btn("Connect Kroger").click();
await see(txt("Quantity 2.5"));
await p.evaluate(() => globalThis.__groceryReview.loseAccess());
await see(btn("Connect Kroger"));
await see(txt("Quantity 2.5"));
await shot("disconnect");
await open("/account");
await txt("Report a problem").click();
await see(txt("Tell us what went wrong."));
await p.getByRole("textbox").fill("Oops");
await btn("Review email report").click();
await see(p.getByText(/Add a few details/));
await shot("report");
await open("/households");
await see(txt("Households aren’t available right now"));
await open("/saved-recipes");
await see(txt("Saved recipes aren’t available right now"));
await btn("Go home").click();
await see(txt("Good meals start here."));
'
```

## Gotchas

Use only the short invalid draft. Never open email, support or account deletion.
