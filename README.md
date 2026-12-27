# Grocery Agent

[![CI](https://github.com/aranlucas/grocery-agent-mobile/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/aranlucas/grocery-agent-mobile/actions/workflows/ci.yml)

An Expo app that turns meal ideas and budgets into a grocery list, matches it to Kroger products and helps you tick it off in the store. Chat runs on the [agents gateway](https://github.com/aranlucas/agents); saved lists and the pantry come from the [grocery MCP server](https://github.com/aranlucas/grocery-shopping-mcp) and need a Kroger connection.

[Check the chat gateway](https://agents.lucasarango.space/ready) · [Connect Kroger](https://auth.lucasarango.space/account/connections)

![Illustration of fresh groceries becoming a checked shared shopping list](docs/images/readme-cover.png)

_The app screenshots below show shopping in store mode._

<img src="docs/images/store-mode.png" alt="Store mode with items grouped by kind of food and an Undo bar" width="260"> <img src="docs/images/store-mode-finished.png" alt="Store mode after everything is ticked" width="260">

## Run it

Requirements: Node.js from [.node-version](.node-version), pnpm from [package.json](package.json), and an Expo development build (Expo Go does not work). Android builds need the Android SDK; iOS builds need macOS and Xcode.

```sh
pnpm install
pnpm dev                    # varlock loads .env.schema; values come from Infisical
pnpm exec expo-agent-cli dev --android   # or --ios: build and open a development build
pnpm start                   # same as pnpm dev
pnpm web                     # https://grocery-mobile.localhost; first run may ask for sudo
```

Variables are declared in [.env.schema](.env.schema). `pnpm dev` (`varlock run`) fills them from the `/grocery-agent-mobile` folder of the `dev` environment in our Infisical, using the login in your Keychain (see the homelab Infisical README). Without a login, set `NO_INFISICAL=true` and provide the variables in your environment or an ignored `.env.local`.

`EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL` overrides the production gateway. Use `https://agents-gateway-development.up.railway.app` for development and preview.

`EXPO_PUBLIC_AUTH_CLIENT_ID` is a public client created at https://auth.lucasarango.space/account/operator, one per environment: redirect `grocery-agent://auth/sso-callback`, `token_endpoint_auth_method` `none`, `authorization_code` with S256 PKCE and `refresh_token`, and scopes `agents:access`, `offline_access` and `mcp:tools`. Public sign-up is closed; an operator creates each member's account in the auth repo.

## Checks

`pnpm validate` runs every check CI runs on a pull request, without a device or secrets. It needs Chromium once: `pnpm exec e2e-web install chromium`.

### Native saved-list journey

CI also runs a fixture app on Android. To run it yourself you need JDK 17, the Android SDK and a running emulator:

```sh
export CI=1 GROCERY_E2E=1 EXPO_NO_DOTENV=1 SENTRY_DISABLE_AUTO_UPLOAD=true
pnpm exec expo prebuild --platform android --no-install
(cd android && ./gradlew :app:assembleRelease)
adb reverse tcp:8855 tcp:8855
adb install -r android/app/build/outputs/apk/release/app-release.apk
pnpm exec e2e run --target android
```

Delete the generated `android/` project before you build the real app.

Android releases are described in [RELEASING.md](RELEASING.md). Report security issues privately as described in [SECURITY.md](SECURITY.md).
