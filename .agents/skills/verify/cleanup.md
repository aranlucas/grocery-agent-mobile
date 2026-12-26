# Stop the fixture review

Use the original shell or paste the printed RUN, REPO and EVIDENCE assignments into a fresh zsh. Leave the run folder first. Only the recorded wrapper, server and proxy may be signaled. If inspection fails or another process occupies the directory, keep the run and investigate before retrying. Require exit zero and the printed evidence path.

```sh
review_cleanup() (
  [ -n "$RUN" ] && [ -f "$RUN/.verify-run" ] && [ -d "$EVIDENCE" ] && [ "$RUN" != "$PWD" ] || exit 1
  case "$(cd "$EVIDENCE" && pwd -P)/" in "$RUN/"*) exit 1;; esac
  owners() {
    lsof -nP -a -u "$(id -u)" -d cwd -Fpn > "$RUN/cwd" && grep -qx "p$$" "$RUN/cwd" &&
      awk -v root="n$RUN/" '/^p/{pid=substr($0,2)} index($0"/",root)==1 {print pid}' "$RUN/cwd" | sort -u > "$RUN/occupants"
  }
  known() {
    ps -ww -p "$1" -o pid=,lstart=,comm= > "$RUN/check" && grep -Fqx -f "$RUN/check" "$RUN/identity" &&
      grep -qx "$1" "$RUN/occupants"
  }
  inspect() {
    ps -ax -o pid= > "$RUN/ps" && grep -Eq "^[[:space:]]*$$$" "$RUN/ps" && owners || return 1
    if [ -s "$RUN/occupants" ] && [ ! -s "$RUN/ids" ]; then return 1; fi
    while read -r pid; do grep -qx "$pid" "$RUN/ids" && known "$pid" || return 1; done < "$RUN/occupants"
    if [ -f "$RUN/ids" ]; then
      while read -r pid; do
        if kill -0 "$pid" 2>/dev/null; then
          grep -Eq "^[[:space:]]*${pid}$" "$RUN/ps" && known "$pid" || return 1
        fi
      done < "$RUN/ids"
    fi
  }
  inspect || exit 1
  ports=
  if [ -f "$RUN/port" ]; then
    ports=$(cat "$RUN/port") || exit 1
    if [ -s "$RUN/backend" ]; then read -r child backend < "$RUN/backend" || exit 1; ports="$ports,$backend"; fi
    result=0; lsof -nP -iTCP:"$ports" -sTCP:LISTEN -Fp > "$RUN/busy" || result=$?
    [ "$result" -le 1 ] || exit 1
    for pid in $(sed -n 's/^p//p' "$RUN/busy"); do grep -qx "$pid" "$RUN/occupants" || exit 1; done
    if [ -s "$RUN/occupants" ]; then
      [ "$result" = 0 ] && [ -s "$RUN/identity" ] || exit 1
      for pid in $(tail -2 "$RUN/ids"); do
        if kill -0 "$pid" 2>/dev/null; then grep -qx "p$pid" "$RUN/busy" || exit 1; fi
      done
    fi
  fi
  if [ -s "$RUN/occupants" ]; then
    while read -r pid; do
      if kill -0 "$pid" 2>/dev/null; then known "$pid" && kill -TERM "$pid" || exit 1; fi
    done < "$RUN/ids"
    for n in {1..15}; do owners || exit 1; [ -s "$RUN/occupants" ] || break; sleep 1; done
  fi
  inspect && [ ! -s "$RUN/occupants" ] || exit 1
  if [ -n "$ports" ]; then
    result=0; lsof -nP -iTCP:"$ports" -sTCP:LISTEN > "$RUN/busy" || result=$?
    [ "$result" = 1 ] && [ ! -s "$RUN/busy" ] || exit 1
  fi
  python3 -I -c 'import socket,sys,shutil
held=[]
for port in filter(None,sys.argv[2].split(",")):
 s=socket.socket()
 s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)
 s.bind(("127.0.0.1",int(port)))
 s.listen()
 held.append(s)
shutil.rmtree(sys.argv[1])' "${RUN:?}" "$ports" && test -d "$EVIDENCE" && printf 'Evidence: %s\n' "$EVIDENCE"
)
review_cleanup
```
