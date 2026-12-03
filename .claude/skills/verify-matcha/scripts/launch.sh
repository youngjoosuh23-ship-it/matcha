#!/usr/bin/env bash
# 검증용 인스턴스 띄우기: 로컬 에뮬레이터(auth 9099, firestore 8080, storage 9199) + 에뮬레이터 모드 개발 서버(3100).
# 빈 데이터에서 시작한다. 운영 프로젝트에는 절대 붙지 않는다 (project demo-matcha).
set -euo pipefail
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"; cd "$ROOT"
RUN="$ROOT/.verify-run"
export PATH="/opt/homebrew/opt/openjdk/bin:$PATH"
for port in 9099 8080 9199 3100; do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
    echo "port $port is already in use. Another instance may be running: run doctor.sh, or cleanup.sh if it is ours. Not starting a second one." >&2; exit 1
  fi
done
mkdir -p "$RUN"
# 각 프로세스를 자기 프로세스 그룹으로 띄워 cleanup이 우리가 띄운 것만 끈다
set -m
nohup firebase emulators:start --only auth,firestore,storage --project demo-matcha > "$RUN/emulators.log" 2>&1 &
echo $! > "$RUN/emulators.pid"
MATCHA_EMULATORS=1 nohup npx vite --port 3100 --strictPort --host 127.0.0.1 > "$RUN/vite.log" 2>&1 &
echo $! > "$RUN/vite.pid"
set +m
for i in $(seq 1 120); do
  if grep -q "All emulators ready" "$RUN/emulators.log" && curl -fsS -o /dev/null http://127.0.0.1:3100/; then
    echo "ready: app http://127.0.0.1:3100  (emulators auth:9099 firestore:8080 storage:9199, project demo-matcha)"; exit 0
  fi
  if ! kill -0 "$(cat "$RUN/emulators.pid")" 2>/dev/null; then echo "emulators exited:"; tail -20 "$RUN/emulators.log"; exit 1; fi
  sleep 1
done
echo "timed out waiting for ready. Logs: $RUN/emulators.log $RUN/vite.log" >&2; exit 1
