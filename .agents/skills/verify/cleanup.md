# Stop the fixture review

Use the original shell or paste the printed RUN, REPO and EVIDENCE assignments in a fresh zsh first. Leave the run directory before stopping it. This checks the private working directory again before signaling each PID. Require a zero exit, no remaining listeners and the printed evidence path.

```sh
review_cleanup() (
  [ -n "$RUN" ] && [ -f "$RUN/.verify-run" ] && [ -d "$EVIDENCE" ] && [ "$RUN" != "$PWD" ] || exit 1
  case "$EVIDENCE/" in "$RUN/"*) exit 1;; esac
  owners() { lsof -nP -a -u "$(id -u)" -d cwd -Fpn > "$RUN/cwd" && grep -qx "p$$" "$RUN/cwd" && awk -v root="n$RUN/" '/^p/{pid=substr($0,2)} index($0"/",root)==1 {print pid}' "$RUN/cwd"; }
  ps -p $$ >/dev/null && ids=$(owners) || exit 1
  app_pid=
  ports=$(cat "$RUN/port" 2>/dev/null)
  if [ -s "$RUN/pid" ]; then
    app_pid=$(cat "$RUN/pid")
    if printf '%s\n' "$ids" | grep -qx "$app_pid"; then kill -TERM "$app_pid"; ids=$(owners) || exit 1; fi
  fi
  if [ -s "$RUN/routes" ] && backend=$(jq -er '.routes[0].port' "$RUN/routes"); then ports="$ports,$backend"; fi
  for n in {1..15}; do
    [ -n "$ids" ] || break
    for pid in $(printf '%s\n' "$ids"); do
      lsof -a -p "$pid" -d cwd -Fn | grep -qF "n$RUN/" && kill -TERM "$pid"
    done
    sleep 1
    ids=$(owners) || exit 1
  done
  [ -z "$ids" ] || exit 1
  if [ -n "$app_pid" ] && kill -0 "$app_pid" 2>/dev/null; then exit 1; fi
  if [ -n "$ports" ] && lsof -nP -iTCP:"$ports" -sTCP:LISTEN; then exit 1; fi
  rm -rf "${RUN:?}" && test -d "$EVIDENCE" && printf 'Evidence: %s\n' "$EVIDENCE"
)
review_cleanup
```
