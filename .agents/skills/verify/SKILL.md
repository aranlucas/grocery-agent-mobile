---
name: verify
description: Check Grocery Agent screens with local sample data in headless Chromium after changing forms, chat, plans, lists, shopping or pantry. Skip docs and release-only changes.
---

# Verify Grocery Agent

Use one zsh session at the repo root on macOS. Have Node, pnpm, Python 3, jq and the project’s Chromium installed. The review build substitutes sign-in, chat, Kroger and the grocery server. Never load a real account or the regular web command. Run one review at a time.

## Launch

This copies only build inputs, installs in a temporary home and exports the real screens. Only the temporary copy uses a client-rendered web export. The browser chooses the theme and formats the sample dates on first render. Each page starts signed in with sample data unless you select another scenario. No database or migrations are needed. Set VERIFY_EVIDENCE to a fresh directory outside the checkout or use the default.

```sh
REPO=$PWD; RUN=; CHECKED=; APP=; EVIDENCE=${VERIFY_EVIDENCE:-$(mktemp -d)}
export PLAYWRIGHT_BROWSERS_PATH=${PLAYWRIGHT_BROWSERS_PATH:-"$HOME/Library/Caches/ms-playwright"}
iso() { env -i PATH="$PATH" HOME="${RUN:?}/home" TMPDIR="$RUN/tmp" CI=1 HUSKY=0 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1 PLAYWRIGHT_BROWSERS_PATH="$PLAYWRIGHT_BROWSERS_PATH" PORTLESS_STATE_DIR="$RUN/proxy" PORTLESS_HTTPS=0 PORTLESS_SYNC_HOSTS=0 PORTLESS_PORT="$PORTLESS_PORT" "$@" </dev/null; }
proxy() { iso "$RUN/app/node_modules/.bin/portless" "$@"; }
sources() { git rev-parse HEAD && python3 -c 'import pathlib,hashlib
for name in "src assets plugins scripts/ui-review scripts/ui-review.mjs index.js app.json app.config.js metro.config.js tsconfig.json package.json pnpm-lock.yaml pnpm-workspace.yaml".split():
 p=pathlib.Path(name)
 for f in sorted(p.rglob("*")) if p.is_dir() else [p]:
  if f.name.startswith(".env"): continue
  if f.is_file(): print(f,f.stat().st_mtime_ns,hashlib.sha256(f.read_bytes()).hexdigest())
  elif not f.is_dir(): raise FileNotFoundError(f)'; }
listener() {
  lsof -nP -iTCP:"$1" -sTCP:LISTEN -Fp > "$RUN/listener" &&
    [ "$(sed -n 's/^p//p' "$RUN/listener" | sort -u)" = "$2" ]
}
identities() {
  while read -r pid; do ps -ww -p "$pid" -o pid=,lstart=,comm= || return 1; done < "$RUN/ids"
}
launch() {
  RUN=$(mktemp -d) && RUN=$(cd "$RUN" && pwd -P) && [ -n "$EVIDENCE" ] && mkdir -p "$RUN/home" "$RUN/tmp" "$EVIDENCE" && touch "$RUN/.verify-run" || return 1
  printf 'RUN=%q REPO=%q EVIDENCE=%q\n' "$RUN" "$REPO" "$EVIDENCE"
  EVIDENCE=$(cd "$EVIDENCE" && pwd -P) || return 1
  sources > "$RUN/source" && mkdir "$RUN/app" &&
    tar --exclude='.env*' --exclude='*/.env*' -cf "$RUN/files.tar" src assets plugins scripts/ui-review scripts/ui-review.mjs index.js app.json app.config.js metro.config.js tsconfig.json package.json pnpm-lock.yaml pnpm-workspace.yaml &&
    tar -xf "$RUN/files.tar" -C "$RUN/app" &&
    (cd "$RUN/app" && iso pnpm install --frozen-lockfile > "$EVIDENCE/install.log" 2>&1 &&
      iso node -e 'const app=require("./app.json");app.expo.web.output="single";require("fs").writeFileSync("app.json",JSON.stringify(app))' &&
      iso node scripts/ui-review.mjs --export > "$EVIDENCE/build.log" 2>&1) || return 1
  PORTLESS_PORT=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})') || return 1
  set -- "$RUN"/tmp/review-web-*
  [ "$#" = 1 ] && [ -f "$1/index.html" ] && mv "$1" "$RUN/site" || return 1
  (cd "$RUN/site" && exec env -i PATH="$PATH" HOME="$RUN/home" PORTLESS_STATE_DIR="$RUN/proxy" PORTLESS_HTTPS=0 PORTLESS_SYNC_HOSTS=0 PORTLESS_PORT="$PORTLESS_PORT" "$RUN/app/node_modules/.bin/portless" run --no-worktree --name verify.grocery python3 -c 'import os,http.server as h
class Page(h.SimpleHTTPRequestHandler):
 def translate_path(self,path):
  f=super().translate_path(path)
  return f if os.path.isfile(f) else os.path.abspath("index.html")
server=h.ThreadingHTTPServer(("127.0.0.1",int(os.environ["PORT"])),Page)
with open("../backend","x") as record: print(os.getpid(),os.environ["PORT"],file=record)
server.serve_forever()') > "$EVIDENCE/app.log" 2>&1 </dev/null & APP=$!
  printf '%s\n' "$APP" > "$RUN/pid" && echo "$PORTLESS_PORT" > "$RUN/port" && URL_BASE=$(proxy get verify.grocery --no-worktree) && curl --noproxy "*" -fsS -m 10 --retry 20 --retry-delay 1 --retry-all-errors "$URL_BASE/" -o "$RUN/page" &&
    read -r CHILD BACKEND < "$RUN/backend" && PROXY_PID=$(cat "$RUN/proxy/proxy.pid") &&
    [ "$(ps -p "$CHILD" -o ppid= | xargs)" = "$APP" ] &&
    listener "$PORTLESS_PORT" "$PROXY_PID" && listener "$BACKEND" "$CHILD" &&
    printf '%s\n' "$APP" "$CHILD" "$PROXY_PID" > "$RUN/ids" &&
    identities > "$RUN/identity" && touch "$RUN/ready"
}
launch
```

Save the printed variables for cleanup. On failure read the install, build and app logs in the evidence directory, then clean up. After editing, clean up and launch again.

## Doctor

```sh
review_browser() (
  cd "${RUN:?}/app" || exit 1
  iso env URL_BASE="$URL_BASE" EVIDENCE="$EVIDENCE" node -e 'const {chromium}=require("module").createRequire(require.resolve("@e2e-dev/web"))("playwright-core")
const assert=require("node:assert/strict"), {URL_BASE,EVIDENCE}=process.env
;(async()=>{
const browser=await chromium.launch({args:["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE *.localhost, EXCLUDE 127.0.0.1"]})
try {
const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:"reduce"})
p.setDefaultTimeout(12000)
await p.route("**/*",r=>new URL(r.request().url()).origin===URL_BASE?r.continue():r.abort())
p.on("console",m=>{if(m.type()!=="error")return;const t=m.text();if(t.startsWith("styleq: tailwind typeof undefined"))return console.log("known warning:",t);console.error(t);process.exitCode=1})
p.on("pageerror",e=>{console.error(e.message);process.exitCode=1})
const btn=name=>p.getByRole("button",{name,exact:true}), txt=t=>p.getByText(t,{exact:true}), box=s=>p.getByPlaceholder(s,{exact:true})
const see=async l=>{await l.waitFor({state:"visible"});console.log(await l.innerText())}
const shot=async name=>{console.log(name,await p.locator("body").innerText());await p.screenshot({path:EVIDENCE+"/"+name+".png"})}
const open=async(path,scenario="content")=>{await p.goto(URL_BASE+path);await p.waitForFunction(()=>globalThis.__groceryReview,null,{timeout:90000});await p.evaluate(s=>globalThis.__groceryReview.scenario(s),scenario)}
const state=()=>p.evaluate(()=>globalThis.__groceryReview.snapshot())
'"$1"'
} finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})'
)
current_build() {
  [ -n "$RUN" ] && [ -f "$RUN/ready" ] && [ -n "$APP" ] && kill -0 "$APP" &&
    [ "$PWD" = "$REPO" ] && sources > "$RUN/current" && cmp "$RUN/current" "$RUN/source" &&
    [ "$PORTLESS_PORT" = "$(cat "$RUN/port")" ] && [ "$URL_BASE" = "http://verify.grocery.localhost:$PORTLESS_PORT" ] &&
    [ "$APP" = "$(cat "$RUN/pid")" ] && read -r CHILD BACKEND < "$RUN/backend" &&
    PROXY_PID=$(cat "$RUN/proxy/proxy.pid") && printf '%s\n' "$APP" "$CHILD" "$PROXY_PID" | cmp - "$RUN/ids" &&
    identities > "$RUN/live" && cmp "$RUN/live" "$RUN/identity" &&
    listener "$PORTLESS_PORT" "$PROXY_PID" && listener "$BACKEND" "$CHILD" &&
    proxy doctor > "$EVIDENCE/proxy.txt" && grep -F "PID file points to the responding proxy" "$EVIDENCE/proxy.txt" &&
    proxy list --json > "$RUN/routes" && jq -e --arg pid "$APP" '.routes | length==1 and .[0].hostname=="verify.grocery.localhost" and (.[0].pid|tostring)==$pid' "$RUN/routes" &&
    [ "$(jq -er '.routes[0].port' "$RUN/routes")" = "$BACKEND" ] &&
    curl --noproxy "*" -m 10 -fsS "$URL_BASE/" -o "$RUN/page" && cmp "$RUN/page" "$RUN/site/index.html"
}
doctor() { CHECKED=; current_build && review_browser 'await open("/");await see(txt("Good meals start here."));assert.equal((await state()).pantry.length,2)' && CHECKED=$RUN; }
drive() { [ -n "$CHECKED" ] && [ "$CHECKED" = "$RUN" ] && current_build && review_browser "$1"; }
doctor
```

Require exit zero, the responding proxy PID, a matching route and “Good meals start here.” The guard checks source times and hashes, recorded process identities, both listeners and the served page. Each drive repeats the checks.

## Drive and evidence

Use the [feature map](features/README.md). Capture each command’s output and inspect the PNGs in `$EVIDENCE`. For shared changes run all five journeys. Run `pnpm validate` separately in a clean worktree with no existing export output.

## Clean up

Run [cleanup](cleanup.md) even if setup or Doctor failed. Keep the evidence directory.

## Report

Give the commit, commands, observed UI, saved changes, screenshots and gaps. Exclude real auth, gateway, chat, MCP, Kroger, email, native keyboards, Android Back and device accessibility from claims.
