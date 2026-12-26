# Chat and grocery plan

Recover a failed message and inspect the proposed cart.

## Sub-features

Retry, search history, open a chat, expand notes and cancel the cart prompt.

## How to get to it (user POV)

Open Chat → Previous chats. Return to the grocery plan from Home.

## Driving it with Playwright

Preconditions: Doctor passed in this shell. Each run opens a fresh browser.

Retry to see Plan dinner. Search xyz for no matches and brunch for the weekend thread. Open it to see the sample dinner. Expand the plan and deals. Cancel after verifying the prompt says two matched items.

```sh
drive '
await open("/", "chat-error");
await txt("Plan in chat").click();
await see(p.getByText(/Couldn’t reach Grocery Agent/));
await txt("Retry").click();
await see(txt("Plan dinner"));
await shot("retry");
await open("/");
await txt("Chat history").click();
await see(txt("Pantry restock"));
const search = box("Search loaded chats");
await search.fill("xyz");
await see(txt("No matching chats"));
await search.fill("brunch");
await txt("Weekend brunch with friends").click();
await see(txt("Plan an easy dinner for two."));
await shot("chat");
await open("/list");
await see(txt("3 items · 2 matched to Kroger"));
await txt("Meal plan").click();
await see(p.getByText(/Roasted tomato pasta/));
await txt("Weekly deals").click();
await see(txt("Check your store for current offers."));
await btn("Add to Kroger cart").click();
await see(txt("Add 2 matched items to Kroger?"));
await shot("confirmation");
await btn("Cancel").click();
await txt("Add 2 matched items to Kroger?").waitFor({ state: "hidden" });
'
```

## Gotchas

The fixture changes the thread ID but reuses the sample transcript. No products are ordered.
