# Android releases

Signed APKs are built and published only by the manually dispatched [Release Android APK workflow](.github/workflows/release-android.yml): **Actions → Release Android APK → Run workflow**, or `gh workflow run release-android.yml --ref <branch-or-tag>`. Pushes and pull requests never build or publish APKs.

The workflow runs `pnpm validate`, builds a signed APK on the GitHub runner with the EAS `production-apk` profile (`eas build --local`), and publishes `grocery-agent-<version>.apk` and its `.sha256` to **Releases** under tag `grocery-v<version>`.

- The version comes from `app.json` and must match `package.json`. Bump both before each release; existing tags and releases are never overwritten. EAS increments the Android version code.
- The `production` EAS profile builds a Play Store App Bundle; `production-apk` builds the direct-download APK.
- The release is created as a draft and published only after both assets upload. If publishing fails, finish or delete that draft (and its tag) in **Releases** before retrying the same version.
- Install and test the published APK before announcing it.

## One-time setup

In **Settings → Secrets and variables → Actions**:

| Type                | Name                                 | Value                                                                                         |
| ------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------- |
| Secret              | `EXPO_TOKEN`                         | Expo access token for the `@aranlucas/grocery-agent` EAS project and its Android credentials. |
| Variable            | `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`  | Production key beginning with `pk_live_`.                                                     |
| Variable            | `EXPO_PUBLIC_COPILOTKIT_RUNTIME_URL` | Production gateway URL (`extra.copilotKitRuntimeUrl` in `app.json`).                          |
| Variable            | `EXPO_PUBLIC_GROCERY_MARKETING_URL`  | Production marketing URL (`extra.marketingBaseUrl` in `app.json`).                            |
| Variable (optional) | `EXPO_PUBLIC_SENTRY_DSN`             | Runtime error reporting DSN.                                                                  |

The EAS project must already hold the Android signing credentials for `production-apk`; non-interactive builds cannot create them. Keep reusing the existing keystore so installed copies can update. Never commit a keystore or its passwords, and keep Clerk secret keys on the server. EAS variables with Secret visibility are not available to local builds ([Expo local builds](https://docs.expo.dev/build-reference/local-builds/)).

The workflow uses the automatic `github.token` to publish; no personal access token is needed. Sentry source-map upload is disabled for release builds.

## Local command limitation

The `publish:production-apk:android` package script can overwrite assets on an existing release. Do not use it; use the workflow.
