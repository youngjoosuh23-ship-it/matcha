#!/usr/bin/env bash
# 읽기 전용 점검: 이 인스턴스를 조작해도 되는가? 하나라도 FAIL이면 조작하지 말고 cleanup.sh → launch.sh.
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; RUN="$ROOT/.verify-run"; ok=1
say() { printf "%-5s %s\n" "$1" "$2"; if [ "$1" = FAIL ]; then ok=0; fi; return 0; }
for name in emulators vite; do
  f="$RUN/$name.pid"
  if [ -f "$f" ] && kill -0 "$(cat "$f")" 2>/dev/null; then say OK "$name running (pgid $(cat "$f"))"; else say FAIL "$name not running (no live pid in $f)"; fi
done
own() { # port를 듣는 프로세스가 우리가 띄운 것(그 pid 또는 그 자식)인지. firestore 에뮬레이터(java)는 firebase의 자식이지만 자기 그룹으로 뜬다
  local port=$1 grp=$2 lp pid; lp=$(lsof -nP -tiTCP:$port -sTCP:LISTEN 2>/dev/null | head -1)
  [ -z "$lp" ] && { say FAIL "port $port: nothing listening"; return; }
  pid=$(cat "$RUN/$grp.pid" 2>/dev/null)
  if [ -n "$pid" ] && { [ "$(ps -o pgid= -p "$lp" | tr -d ' ')" = "$pid" ] || [ "$(ps -o ppid= -p "$lp" | tr -d ' ')" = "$pid" ]; }; then say OK "port $port owned by our $grp"; else say FAIL "port $port owned by pid $lp, not ours"; fi
}
own 9099 emulators; own 8080 emulators; own 9199 emulators; own 3100 vite
curl -fsS -o /dev/null http://127.0.0.1:9099/emulator/v1/projects/demo-matcha/config && say OK "auth emulator serves project demo-matcha" || say FAIL "auth emulator not answering for demo-matcha"
[ "$(curl -fsS http://127.0.0.1:8080/ 2>/dev/null)" = "Ok" ] && say OK "firestore emulator answering" || say FAIL "firestore emulator not answering"
curl -fsS http://127.0.0.1:3100/@vite/env 2>/dev/null | grep -q '"process.env.MATCHA_EMULATORS": "1"' && say OK "app built in emulator mode (MATCHA_EMULATORS=1)" || say FAIL "app on :3100 is NOT in emulator mode: it would talk to production. Do not drive it."
[ -d "$(dirname "$0")/../.deps/node_modules/playwright-core" ] && say OK "playwright-core installed" || say FAIL "run scripts/setup.sh"
[ $ok = 1 ] && echo "doctor: healthy" || { echo "doctor: NOT healthy"; exit 1; }
