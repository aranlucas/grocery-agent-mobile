# Changelog

## [1.2.1](https://github.com/aranlucas/grocery-agent-mobile/compare/grocery-v1.2.0...grocery-v1.2.1) (2027-01-01)


### Bug Fixes

* **auth:** use auth.lucasarango.space for shared sign-in and token verification ([f9bc8d2](https://github.com/aranlucas/grocery-agent-mobile/commit/f9bc8d2d8faa9c36fd667866dafbf4173f6f38ff))
* keep Kroger access in chat after the app has been idle ([#117](https://github.com/aranlucas/grocery-agent-mobile/issues/117)) ([4215c1c](https://github.com/aranlucas/grocery-agent-mobile/commit/4215c1c9467d35a2a545bbfe938fbb592a56b0d1))
* keep substituted products unchecked during shopping ([#108](https://github.com/aranlucas/grocery-agent-mobile/issues/108)) ([667fa9c](https://github.com/aranlucas/grocery-agent-mobile/commit/667fa9cdb3ffec10633dc12c9cb0acd494ede7fe))
* show the proposed cart cost and accept decimal quantities ([#105](https://github.com/aranlucas/grocery-agent-mobile/issues/105)) ([c53d83f](https://github.com/aranlucas/grocery-agent-mobile/commit/c53d83f01badc895e822fce8843ecda9542de996))

## [1.2.0](https://github.com/aranlucas/grocery-agent-mobile/compare/grocery-v1.1.0...grocery-v1.2.0) (2026-12-26)


### Features

* add store mode for shopping the grocery plan without signal ([#92](https://github.com/aranlucas/grocery-agent-mobile/issues/92)) ([e0430d3](https://github.com/aranlucas/grocery-agent-mobile/commit/e0430d318a360348692f4d4112461f5d03394bf4))
* load saved lists and pantry from the grocery MCP server ([#94](https://github.com/aranlucas/grocery-agent-mobile/issues/94)) ([b10991a](https://github.com/aranlucas/grocery-agent-mobile/commit/b10991a9732037c5a06c07720eec8753ea120812))


### Bug Fixes

* keep pantry actions and web form controls usable on narrow screens ([#102](https://github.com/aranlucas/grocery-agent-mobile/issues/102)) ([b9f36fc](https://github.com/aranlucas/grocery-agent-mobile/commit/b9f36fc0e619f72b5607a03ac4c5769418f03a62))


### Performance Improvements

* speed up streaming chat replies and share the grocery server connection ([#96](https://github.com/aranlucas/grocery-agent-mobile/issues/96)) ([a75578f](https://github.com/aranlucas/grocery-agent-mobile/commit/a75578f196009a58a40b718add949437d00223b8))

## [1.1.0](https://github.com/aranlucas/grocery-agent-mobile/compare/grocery-v1.0.4...grocery-v1.1.0) (2026-12-23)


### Features

* add a pantry screen, browser screen checks and Release Please ([#80](https://github.com/aranlucas/grocery-agent-mobile/issues/80)) ([16f52d0](https://github.com/aranlucas/grocery-agent-mobile/commit/16f52d0cd4b9ebf72c965f0d7e5a7d7242e87906))
* **auth:** sign in with the shared auth ([#72](https://github.com/aranlucas/grocery-agent-mobile/issues/72)) ([3c123ce](https://github.com/aranlucas/grocery-agent-mobile/commit/3c123ce58bc882e22f2fc4bca1aebf833f505d45))
* **mobile:** polish grocery planning workflows ([#13](https://github.com/aranlucas/grocery-agent-mobile/issues/13)) ([6599c27](https://github.com/aranlucas/grocery-agent-mobile/commit/6599c27a7df8164e7c9aaf7f6fbf1c46525d9d4a))


### Bug Fixes

* align Expo dependencies before pushes ([#41](https://github.com/aranlucas/grocery-agent-mobile/issues/41)) ([deb2c35](https://github.com/aranlucas/grocery-agent-mobile/commit/deb2c35561c3b4c1b916e255b7b08e2e0e461362))
* align Expo SDK 58 dependencies ([#52](https://github.com/aranlucas/grocery-agent-mobile/issues/52)) ([61a734f](https://github.com/aranlucas/grocery-agent-mobile/commit/61a734ff07ad40c333a781b07f109277c07a8fb5))
* align Expo SDK 58 patch dependencies ([#46](https://github.com/aranlucas/grocery-agent-mobile/issues/46)) ([6714532](https://github.com/aranlucas/grocery-agent-mobile/commit/67145323d87139b357c184204b5bf23b6ae695de))
* **deps:** align native packages with Expo SDK 58 ([d2a36f9](https://github.com/aranlucas/grocery-agent-mobile/commit/d2a36f96b5ad0a1a3930694dcf77f53954a6dcad))
* **deps:** update vulnerable transitive dependencies ([#83](https://github.com/aranlucas/grocery-agent-mobile/issues/83)) ([c733273](https://github.com/aranlucas/grocery-agent-mobile/commit/c733273b50ad8ce31caede482e802a646be7e69d))
* **deps:** update ws for GHSA-w7p6-25gg-jppr and GHSA-rx28-c24h-x234 ([#67](https://github.com/aranlucas/grocery-agent-mobile/issues/67)) ([c3e5c68](https://github.com/aranlucas/grocery-agent-mobile/commit/c3e5c68c7a357b0d7d9d5f4d1d299f2f03c515a0))
* enforce native-safe Tailwind lint and share test aliases ([#28](https://github.com/aranlucas/grocery-agent-mobile/issues/28)) ([bbf6bcf](https://github.com/aranlucas/grocery-agent-mobile/commit/bbf6bcf5c77b61614ccd84c2da2a04d1c7d329d0))
* enlarge web header action touch targets to 56px ([#10](https://github.com/aranlucas/grocery-agent-mobile/issues/10)) ([d604c2c](https://github.com/aranlucas/grocery-agent-mobile/commit/d604c2c599b06869610d493237f5464e8d24e9d5))
* **expo:** verify SDK 58 build and auth flow ([#34](https://github.com/aranlucas/grocery-agent-mobile/issues/34)) ([57f16ce](https://github.com/aranlucas/grocery-agent-mobile/commit/57f16ce207bd1961be308c014a2255bf0a427c48))
* harden grocery conversation lifecycle and validation ([#18](https://github.com/aranlucas/grocery-agent-mobile/issues/18)) ([f01734d](https://github.com/aranlucas/grocery-agent-mobile/commit/f01734ddecd96adb476191c8667c180947dd1826))
* keep grocery screen titles visible in gallery previews ([#54](https://github.com/aranlucas/grocery-agent-mobile/issues/54)) ([51022ce](https://github.com/aranlucas/grocery-agent-mobile/commit/51022ce04f39878564ab1e1617b0cb3097bde72d))
* preserve confirmed grocery list edits through an interrupted refresh ([#63](https://github.com/aranlucas/grocery-agent-mobile/issues/63)) ([a30a46d](https://github.com/aranlucas/grocery-agent-mobile/commit/a30a46df61fc101734ae80f5c68e813339a7fdcd))
* review interrupted grocery edits after restart ([#64](https://github.com/aranlucas/grocery-agent-mobile/issues/64)) ([7b8d713](https://github.com/aranlucas/grocery-agent-mobile/commit/7b8d713f53ababb6d40699876cb585f8b8ee4e39))
* secure mobile dependencies on stable Expo SDK 57 ([#17](https://github.com/aranlucas/grocery-agent-mobile/issues/17)) ([2ff2c68](https://github.com/aranlucas/grocery-agent-mobile/commit/2ff2c68323d5b2d10188a8b28792c3e0c3262081))
* use ESLint version supported by Expo React rules ([309141e](https://github.com/aranlucas/grocery-agent-mobile/commit/309141ec3854150b4e69bd89ec4e64e5cdc7d2d1))
* use the configured Expo gateway for Sentry trace propagation ([#77](https://github.com/aranlucas/grocery-agent-mobile/issues/77)) ([7c010e3](https://github.com/aranlucas/grocery-agent-mobile/commit/7c010e3e49900e1df408c6542f0b2556f6e3655f))


### Performance Improvements

* share in-flight reads across saved list and recipe refreshes ([#76](https://github.com/aranlucas/grocery-agent-mobile/issues/76)) ([9380a5f](https://github.com/aranlucas/grocery-agent-mobile/commit/9380a5f52d763da25d9020c37b16dc6842df1c9a))
