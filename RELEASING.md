# Android releases

A release takes two manual steps:

1. **Merge the release PR.** [Release Please](.github/workflows/release-please.yml) keeps a PR open with the next version and changelog. Merging it bumps `app.json` and `package.json`, creates the tag `grocery-v<version>` and drafts the GitHub release. CI on that PR waits until you approve the workflow runs on the PR page, and it cannot merge before the required `ci` check passes.
2. **Build the APK.** Dispatch the [Release Android APK workflow](.github/workflows/release-android.yml) with that tag: **Actions → Release Android APK → Run workflow**, or `gh workflow run release-android.yml -f tag=grocery-v<version>`. This spends EAS build credits, so nothing starts it automatically.

The second workflow checks out the tag, runs `pnpm validate`, builds a signed APK on the GitHub runner with the EAS `production-apk` profile (`eas build --local`), attaches `grocery-agent-<version>.apk` and its `.sha256` to the draft, and publishes it.

- Only user-facing commits such as `feat:`, `fix:` and breaking changes start a release. PRs are squash-merged, so the PR title is the commit that counts.
- Do not edit the version by hand. EAS increments the Android version code.
- The `production` EAS profile builds a Play Store App Bundle; `production-apk` builds the direct-download APK.
- The release stays a draft until both assets upload. If the build or upload fails, dispatch the same tag again. A published release is never overwritten.
- Install and test the published APK before announcing it.

## One-time setup

In **Settings → Secrets and variables → Actions**:

| Type                | Name                                 | Value                                                                                         |
| ------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------- |
| Secret              | `EXPO_TOKEN`                         | Expo access token for the `@aranlucas/grocery-agent` EAS project and its Android credentials. |
| Variable            | `EXPO_PUBLIC_AUTH_CLIENT_ID`         | Production public client ID.                                                                  |
| Variable            | `EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL` | Production gateway URL (`extra.copilotKitRuntimeUrl` in `app.json`).                          |
| Variable            | `EXPO_PUBLIC_GROCERY_MARKETING_URL`  | Production marketing URL (`extra.marketingBaseUrl` in `app.json`).                            |
| Variable (optional) | `EXPO_PUBLIC_SENTRY_DSN`             | Runtime error reporting DSN.                                                                  |

The EAS project must already hold the Android signing credentials for `production-apk`; non-interactive builds cannot create them. Keep reusing the existing keystore so installed copies can update. Never commit a keystore or its passwords. EAS variables with Secret visibility are not available to local builds ([Expo local builds](https://docs.expo.dev/build-reference/local-builds/)).

Both workflows use the automatic `github.token`; no personal access token is needed. Sentry source-map upload is disabled for release builds.
