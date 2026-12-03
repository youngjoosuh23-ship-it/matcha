#!/usr/bin/env bash
# 우리가 띄운 프로세스만 끈다 (이름으로 죽이지 않는다). firebase CLI는 SIGINT를 받으면 에뮬레이터(java 자식)까지 정리한다.
# 증거(.verify-evidence/)는 지우지 않는다.
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; RUN="$ROOT/.verify-run"
pids=""
for name in vite emulators; do
  f="$RUN/$name.pid"; [ -f "$f" ] || continue
  pid=$(cat "$f"); kids=$(pgrep -P "$pid" 2>/dev/null | tr '\n' ' ')
  pids="$pids $pid $kids"
  kill -0 "$pid" 2>/dev/null && { kill -INT -- "-$pid" 2>/dev/null || kill -INT "$pid"; }
done
for i in $(seq 1 30); do
  alive=""; for p in $pids; do kill -0 "$p" 2>/dev/null && alive="$alive $p"; done
  [ -z "$alive" ] && break; sleep 0.5
done
for p in $alive; do kill -KILL "$p" 2>/dev/null && echo "force-killed $p"; done
rm -rf "$RUN"
for port in 9099 8080 9199 3100; do lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1 && echo "warning: port $port still in use by another process (not ours, left alone)"; done
echo "cleaned up. Evidence kept in $ROOT/.verify-evidence/"
