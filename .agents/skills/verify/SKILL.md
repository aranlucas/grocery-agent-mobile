---
name: verify
description: Check a Grocery Agent change by running the real screens on local sample data in a headless phone-sized browser and using them like a shopper. Use after changing screens, UI primitives, lists, pantry, households or chat. Skip for docs, release config and CI-only changes.
---

# Verify Grocery Agent

`scripts/ui-review.mjs` runs the real screens in a temporary copy of the app. Sign-in, the gateway, chat and Kroger are sample data, so no account, secrets or emulator are needed, and no order can be placed.

## Launch

Run from the repo root. Pick another port if 8092 is busy.

```sh
OUT=$(mktemp -d)
pnpm install --frozen-lockfile
CI=1 EXPO_NO_TELEMETRY=1 PORT=8092 node scripts/ui-review.mjs > "$OUT/web.log" 2>&1 & echo $! > "$OUT/pid"
curl -sf --retry 60 --retry-connrefused --retry-delay 1 -o /dev/null http://localhost:8092 && echo up
pw() { (cd "$OUT" && npx -y @playwright/cli@latest -s=grocery "$@"); }
review() { pw run-code "async page => { await page.waitForFunction(() => '__groceryReview' in globalThis, null, { timeout: 90000 }); await page.evaluate(() => globalThis.__groceryReview.$1); }"; }
pw open http://localhost:8092
pw resize 390 844
review "scenario('content')"
```

The app is copied at launch. After a change, start again.

## Drive

Add to a shared list, then make a pantry save fail and try it again.

```sh
pw screenshot --filename=home.png
pw goto 'http://localhost:8092/shared-list?householdId=home-1&householdName=Maple%20House'
review "scenario('content')"
pw fill 'getByRole("textbox",{name:"Add an item"})' 'Oat milk'
pw press Enter
pw click 'getByText("Oat milk")'
pw screenshot --filename=list.png
pw goto http://localhost:8092/pantry
review "scenario('content')"
review "failNext()"
pw fill 'getByRole("textbox",{name:"Olive oil"})' 'Black beans'
pw click 'getByRole("button",{name:"Add to pantry"})'
pw click 'getByText(/Could not reach Grocery Agent/)'
pw --raw eval '(input) => input.value' 'getByRole("textbox",{name:"Olive oil"})'
pw screenshot --filename=failed.png
pw click 'getByRole("button",{name:"Add to pantry"})'
pw --raw eval '() => globalThis.__groceryReview.snapshot().pantry.map((item) => item.name)'
```

Expect `"Black beans"` still in the box after the failure, then `Black beans` in the pantry once. Open the PNGs.

Then open the screen you changed and try to break it:

- each scenario: `empty`, `loading`, `error`, `connected`, `chat-error`, `signed-out`. Empty and failed must look different
- a blank item, a very long name, the same item twice, quantity zero
- Back with an unsaved edit: it must ask to keep or discard
- `pw resize 320 640`, and dark mode with `pw run-code 'async page => page.emulateMedia({colorScheme:"dark"})'`
- `pw --raw console error`

`pnpm validate` is the full check.

## Clean up

```sh
pw close
kill "$(cat "$OUT/pid")"
rm -rf "${OUT:?}"
```

## Report

Give the two printed results, what each PNG showed, and what you tried to break.
Say that these were not checked: real sign-in, the gateway, Kroger, and native keyboard, Back and accessibility behavior. `README.md` has the Android saved-list journey, which needs an emulator.
