# Grocery Agent

[![CI](https://github.com/aranlucas/grocery-agent-mobile/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aranlucas/grocery-agent-mobile/actions/workflows/ci.yml)

**From “what's for dinner?” to a saved list and a Kroger-ready cart.**

Grocery Agent is an Expo app that turns meal ideas, busy weeks and budgets into a plan and a list you can shop from. Chat talks to the grocery agent on the [agents gateway](https://github.com/aranlucas/agents). Saved lists and the pantry come from the [grocery MCP server](https://github.com/aranlucas/grocery-shopping-mcp). Sign-in uses shared auth.

![Illustration of fresh groceries becoming a checked shared shopping list](docs/images/readme-cover.png)

_Concept artwork, not a product screenshot._

## What you can do

Start with a request like _“Plan five practical dinners for two people with a $100 grocery budget.”_

1. **Plan in chat.** Ask for meal ideas, recipes or a grocery list and refine it in conversation.
2. **Review the list.** Check items, quantities and matched products before shopping.
3. **Shop when ready.** You can plan without Kroger. A connected account shows live products and prices and sends confirmed matches to your Kroger cart.
4. **Walk the aisles.** Start shopping opens the plan as large rows grouped by kind of food. Ticks need no signal.
5. **Save lists and track your pantry.** Both need the Kroger connection. Check items off as you shop, and record what you already have. Chat keeps its own pantry and does not read this one yet.
6. **Pick up where you left off.** Reopen a past chat from history.

Saved recipes, households and shared lists are switched off in [features.ts](src/lib/features.ts) until the grocery MCP server has tools for them.

## Shopping in the store

<img src="docs/images/store-mode.png" alt="Store mode with items grouped by kind of food and an Undo bar" width="260"> <img src="docs/images/store-mode-finished.png" alt="Store mode after everything is ticked" width="260">

**Start shopping** on your grocery plan copies the list to the phone. Tap anywhere on a row to tick it; ticked items move to a folded **In the cart** section and the last tap can be undone. The screen stays on until everything is ticked.

- Ticks stay on this phone, under the account that made them. They are not shared with a household or sent anywhere.
- The shop survives closing the app. With no signal, the app offers **Keep shopping** before it can sign in.
- If the same chat changes the list while you shop, ticks stay on items that still match, and a note names what was added, changed or taken off. A ticked item that left the list stays in the cart, marked as such.
- Groups such as Produce and Frozen come from a word list in [food-groups.ts](src/lib/food-groups.ts). They are not the store's aisles.

## Run it

Requirements: Node.js from [.node-version](.node-version), pnpm from [package.json](package.json), and an Expo development build (Expo Go does not work with this app). Android builds need the Android SDK; iOS builds need macOS and Xcode.

```sh
pnpm install
cp .env.example .env.local   # then set EXPO_PUBLIC_AUTH_CLIENT_ID
pnpm start
```

Set EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL explicitly to override the production gateway.

`pnpm exec expo-agent-cli dev --android` (or `--ios`) builds and opens a development build. `pnpm web` serves the browser build at `https://grocery-mobile.localhost` through [Portless](https://github.com/vercel-labs/portless); the first run may ask for `sudo` to bind port 443.

## Develop

Run checks one at a time:

```sh
pnpm check      # lint, formatting, TypeScript
pnpm test       # Vitest
pnpm test:web   # real screens on local sample data, in headless Chromium
pnpm build      # Android and iOS JavaScript export with placeholder config
```

`pnpm validate` runs all of the above plus `expo install --check`, in that order, and needs no device or secrets (about a minute and a half on an M-series Mac). CI runs the same checks on every pull request. `pnpm fmt` fixes formatting.

`pnpm test:web` needs Chromium once per machine: `pnpm exec e2e-web install chromium`. It starts the `review:ui` workspace on a free port and stops it afterwards.

### Native saved-list journey

`pnpm validate` does not open the app on a device. CI does, in the [reliability workflow](.github/workflows/reliability.yml): it builds a separate fixture app (`dev.agents.grocery.e2e`) that talks only to a local server started by the test, so no account is involved. To run it yourself you need JDK 17, the Android SDK and a running emulator:

```sh
export CI=1 GROCERY_E2E=1 EXPO_NO_DOTENV=1 SENTRY_DISABLE_AUTO_UPLOAD=true
pnpm exec expo prebuild --platform android --no-install
(cd android && ./gradlew :app:assembleRelease)
adb reverse tcp:8855 tcp:8855
adb install -r android/app/build/outputs/apk/release/app-release.apk
pnpm exec e2e run --target android
```

The generated `android/` project is the fixture app. Delete it before you build the real app with `pnpm android`.

The Husky `pre-commit` hook runs lint-staged (oxlint and oxfmt on staged files). The `pre-push` hook runs `expo-agent-cli install --fix` and `expo-agent-cli doctor`. If Expo changes `package.json` or `pnpm-lock.yaml`, the push stops so you can review and commit them; it also refuses to run while those files have uncommitted edits.

Dependabot groups weekly Actions and npm updates, excludes incompatible Expo-managed bumps, and [auto-merges](.github/workflows/dependabot-automerge.yml) them once CI passes. CI does not prove native compatibility, so check Expo, React Native and native-module updates on a device before a release.

Conventions for code and agents are in [AGENTS.md](AGENTS.md), Android releases in [RELEASING.md](RELEASING.md), plans in [ROADMAP.md](ROADMAP.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

## Shared sign-in

Native builds require an operator-created public client at https://auth.aranlucas.workers.dev/account/operator. Register `grocery-agent://auth/sso-callback` for development, preview and production (one client per environment). A custom Expo scheme changes this callback. Wait for the sidequest-labs/auth operator form update supporting public native clients. Set `token_endpoint_auth_method` to `none` and enable `authorization_code` with S256 PKCE and `refresh_token`. No secret or logout redirect is used. Sign-out clears this app’s session. The browser may still have an Auth session.

Set EXPO_PUBLIC_AUTH_CLIENT_ID in each EAS environment or .env.local. Set EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL to https://agents-gateway-development.up.railway.app for development and preview or https://agents-gateway.up.railway.app for production. This URL is also the token audience. The gateway must already support GET /session. It verifies the access token and returns the stable subject. Native SecureStore holds only refresh tokens. Scopes are agents:access and offline_access. Connecting Kroger separately requests mcp:tools and offline_access for https://ai-meal-planner-mcp.aranlucas.workers.dev/mcp, so the same client must allow all three scopes. Access tokens last 15 minutes and renew by themselves. A Kroger connection ends after 30 days without use, on sign-out, or when the server refuses it; the screens then ask to connect again.

Public sign-up is closed. For every member, an operator with D1_ACCOUNT_ID, D1_DATABASE_ID and D1_API_TOKEN set for Auth runs `pnpm run create-user member@example.test "Member"` in the auth repo and delivers the generated password securely. Existing members must have their prior IDs mapped on the gateway before cutover. No local database migration is needed. Use a native development build, not Expo Go.
