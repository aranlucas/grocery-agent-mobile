# Grocery Agent

[![CI](https://github.com/aranlucas/grocery-agent-mobile/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aranlucas/grocery-agent-mobile/actions/workflows/ci.yml)

**From “what's for dinner?” to a shared list and a Kroger-ready cart.**

Grocery Agent is an Expo app that turns meal ideas, busy weeks and budgets into a plan your household can shop together. It talks to the grocery agent on the [agents gateway](https://github.com/aranlucas/agents) and signs in with shared auth.

![Illustration of fresh groceries becoming a checked shared shopping list](docs/images/readme-cover.png)

_Concept artwork, not a product screenshot._

## What you can do

Start with a request like _“Plan five practical dinners for two people with a $100 grocery budget.”_

1. **Plan in chat.** Ask for meal ideas, recipes or a grocery list and refine it in conversation.
2. **Review the list.** Check items, quantities and matched products before shopping.
3. **Shop when ready.** Connecting Kroger is optional. A connected account shows live products and prices and sends confirmed matches to your Kroger cart.
4. **Keep what works.** Save lists and recipes, share lists with a household, and reopen a past chat from history.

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
pnpm check   # lint, formatting, TypeScript
pnpm test    # Vitest
pnpm build   # Android and iOS JavaScript export with placeholder config
```

`pnpm validate` runs check, test and `expo install --check`. `pnpm fmt` fixes formatting. CI runs all of the above on every pull request.

The Husky `pre-commit` hook runs lint-staged (oxlint and oxfmt on staged files). The `pre-push` hook runs `expo-agent-cli install --fix` and `expo-agent-cli doctor`. If Expo changes `package.json` or `pnpm-lock.yaml`, the push stops so you can review and commit them; it also refuses to run while those files have uncommitted edits.

Dependabot groups weekly Actions and npm updates, excludes incompatible Expo-managed bumps, and [auto-merges](.github/workflows/dependabot-automerge.yml) them once CI passes. CI does not prove native compatibility, so check Expo, React Native and native-module updates on a device before a release.

Conventions for code and agents are in [AGENTS.md](AGENTS.md), Android releases in [RELEASING.md](RELEASING.md), plans in [ROADMAP.md](ROADMAP.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).

## Shared sign-in

Native builds require an operator-created public client at https://auth.aranlucas.workers.dev/account/operator. Register `grocery-agent://auth/sso-callback` for development, preview and production (one client per environment). A custom Expo scheme changes this callback. Wait for the sidequest-labs/auth operator form update supporting public native clients. Set `token_endpoint_auth_method` to `none` and enable `authorization_code` with S256 PKCE and `refresh_token`. No secret or logout redirect is used. Sign-out clears this app’s session. The browser may still have an Auth session.

Set EXPO_PUBLIC_AUTH_CLIENT_ID in each EAS environment or .env.local. Set EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL to https://agents-gateway-development.up.railway.app for development and preview or https://agents-gateway.up.railway.app for production. This URL is also the token audience. The gateway must already support GET /session. It verifies the access token and returns the stable subject. Native SecureStore holds only the refresh token. Scopes are agents:access and offline_access. Connecting Kroger separately requests mcp:tools for https://ai-meal-planner-mcp.aranlucas.workers.dev/mcp. Reconnect when the short-lived shopping grant expires.

Public sign-up is closed. For every member, an operator with D1_ACCOUNT_ID, D1_DATABASE_ID and D1_API_TOKEN set for Auth runs `pnpm run create-user member@example.test "Member"` in the auth repo and delivers the generated password securely. Existing members must have their prior IDs mapped on the gateway before cutover. No local database migration is needed. Use a native development build, not Expo Go.
