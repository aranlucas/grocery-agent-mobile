# Roadmap

Each line is something a shopper can do once it ships.

## Now

- Pick my Kroger store in the app instead of asking the agent (`/preferred-store` exists).
- Delete or rename a conversation from chat history (app side of the gateway's planned endpoints).

## Next

- Save recipes and share lists with a household again (needs tools on the grocery MCP server; the screens are off in `src/lib/features.ts`).
- Have chat plan around the pantry I keep in the app (the gateway keeps its own pantry today).
- Delete a saved list I no longer want (`delete_shopping_list` exists).
- Start this week's list from last week's list or a past order (`/orders` exists).
- Refresh prices and stock on a list right before sending it to the Kroger cart.
- Accept a suggested cheaper swap for an item, one tap per item.
- Order store mode by my store’s real aisles (needs aisle data).
- Get a push notification when a long planning reply finishes.

## Later

- Shop a saved or shared list in store mode, with everyone’s ticks synced when back online (needs a list service; the plan from chat works today).
- Add groceries from a photo of the fridge, a recipe or a receipt.
- See what each agent reply cost.

## Known bugs

- Pantry, households, saved and shared lists, saved recipes and “Save list” cannot load or save in production: they call `/api/grocery/*`, which the gateway [removed](https://github.com/aranlucas/agents/pull/290).
- Android predictive Back is turned off because the native stack skipped the unsaved-changes prompt; the system back gesture animation is missing until that is fixed.
