# Roadmap

Each line is something a shopper can do once it ships.

## Now

- See and edit my pantry in the app, so plans skip what I already have (the gateway's `/pantry` endpoints exist; the app only reads pantry from chat state).
- Pick my Kroger store in the app instead of asking the agent (`/preferred-store` exists).
- Delete or rename a conversation from chat history (app side of the gateway's planned endpoints).

## Next

- Delete a saved list or recipe I no longer want (needs a gateway `DELETE`).
- Start this week's list from last week's list or a past order (`/orders` exists).
- Refresh prices and stock on a list right before sending it to the Kroger cart.
- Accept a suggested cheaper swap for an item, one tap per item.
- Sort a saved list by store aisle while shopping.
- Get a push notification when a long planning reply finishes.

## Later

- Keep checking items off a shared list with no signal, and sync when back online.
- Add groceries from a photo of the fridge, a recipe or a receipt.
- See what each agent reply cost.

## Known bugs

- Android predictive Back is turned off because the native stack skipped the unsaved-changes prompt; the system back gesture animation is missing until that is fixed.
- Sentry only propagates traces to the gateway when `EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL` is set, so builds that pick the gateway from the Clerk key lose gateway traces (`src/lib/sentry.ts`).
