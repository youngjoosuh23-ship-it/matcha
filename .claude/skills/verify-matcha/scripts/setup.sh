#!/usr/bin/env bash
# 한 번만: 브라우저 조작 도구를 스킬 폴더(.deps, git 무시)에 설치한다. 앱 package.json은 건드리지 않는다.
# 브라우저는 설치하지 않고 이 Mac의 Google Chrome을 쓴다.
set -euo pipefail
D="$(cd "$(dirname "$0")/.." && pwd)"
[ -d "$D/.deps/node_modules/playwright-core" ] && { echo "already installed"; exit 0; }
mkdir -p "$D/.deps" && cd "$D/.deps"
[ -f package.json ] || echo '{"private":true,"type":"module"}' > package.json
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm i -s playwright-core@1.49.1
test -d "/Applications/Google Chrome.app" || echo "warning: Google Chrome not found; drive.mjs uses channel 'chrome'" >&2
echo "installed"
