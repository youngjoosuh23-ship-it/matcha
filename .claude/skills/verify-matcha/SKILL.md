---
name: verify-matcha
description: Drive the real Matcha web app (React + Firebase, mobile PWA) against local Firebase emulators to prove a change works the way a user sees it. Use after changing UI, Firestore/Storage rules, or src/lib/firebase code, when tests alone are not proof. Launches emulators + an emulator-mode dev server, signs users in through the real Google popup flow (auth emulator), drives features with Playwright and reads stored data as evidence. Never touches production.
---

# verify-matcha

말차 웹앱을 실제 브라우저로 조작해 동작을 증명한다. 운영 Firebase에는 절대 붙지 않는다: 앱은 `MATCHA_EMULATORS=1`일 때 로컬 에뮬레이터에만 붙고 프로젝트 ID가 `demo-matcha`라서 설정이 빠져도 운영으로 갈 수 없다 (`src/lib/firebase/config.ts`).

- 사용자가 만지는 면: 휴대폰 크기 웹 UI (390×844). 그 밖의 면: Firestore·Storage 보안 규칙(규칙 테스트 `scripts/test-*-rules.mjs`), Cloud Functions 공공 API 중계(이 스킬은 다루지 않음).
- 기능별 절차: [features/README.md](features/README.md). 한 기능을 증명하려면 그 파일의 진입 경로를 모두 다룬다.

## Launch

```sh
.claude/skills/verify-matcha/scripts/setup.sh    # 한 번만: playwright-core를 스킬 폴더 .deps/에 설치 (브라우저는 Mac의 Google Chrome)
.claude/skills/verify-matcha/scripts/launch.sh   # 에뮬레이터 auth:9099 firestore:8080 storage:9199 + 앱 http://127.0.0.1:3100
```

- 준비 완료 = 스크립트가 `ready: app http://127.0.0.1:3100 ...`를 찍고 0으로 끝남 (에뮬레이터 로그의 `All emulators ready` + 앱 200 응답).
- 매번 빈 데이터로 시작한다. 시드가 필요 없다: 사용자는 로그인하면서 `users/{uid}`가 생긴다. 규칙은 작업 트리의 `firestore.rules`·`storage.rules`를 읽는다.
- 필요한 것: Java (`/opt/homebrew/opt/openjdk/bin`, launch.sh가 PATH에 넣음), `firebase` CLI, `.env`의 `GOOGLE_MAPS_PLATFORM_KEY` (지도가 뜨려면), `firebase-applet-config.json` (git 무시 파일, 저장소 루트에 있어야 함).
- 로그: `.verify-run/emulators.log`, `.verify-run/vite.log`.
- 한 번에 한 인스턴스만: 포트 9099·8080·9199·3100 중 하나라도 쓰고 있으면 launch.sh는 두 번째를 띄우지 않고 실패한다. 남의 인스턴스를 조작하지 말고, doctor로 우리 것인지 확인한다. 사용자가 3000번에 띄운 `npm run dev`(운영 연결)와는 겹치지 않는다. 그쪽은 절대 조작하지 않는다.

## Doctor

```sh
.claude/skills/verify-matcha/scripts/doctor.sh
```

읽기만 한다. 확인 항목: 우리가 띄운 프로세스가 살아 있는지, 네 포트를 우리 프로세스가 듣는지, auth 에뮬레이터가 `demo-matcha`를 서비스하는지, Firestore 에뮬레이터 응답, **앱이 에뮬레이터 모드인지**(`/@vite/env`에 `MATCHA_EMULATORS: "1"`), playwright-core 설치. `doctor: healthy`가 아니면 조작하지 말고 cleanup → launch. 특히 "NOT in emulator mode"는 운영에 쓰게 되는 상태다.

## Drive

```sh
node .claude/skills/verify-matcha/scripts/drive.mjs profile-nickname [runId]   # 구현된 시나리오
HEADED=1 node .claude/skills/verify-matcha/scripts/drive.mjs profile-nickname  # 브라우저 창을 띄워 보기
```

새 시나리오는 `scripts/drive.mjs`의 `journeys`에 함수 하나로 추가하고 `scripts/lib.mjs`를 쓴다.

- `openBrowser()`: Chrome headless.
- `newUser(browser, { email, name, geo }, dir)`: 사용자 한 명 = 브라우저 컨텍스트 하나. 실제 로그인 경로를 그대로 탄다 (동의 체크 3개 → `Google로 시작하기` → 에뮬레이터 팝업에서 `Add new account` → `#email-input`·`#display-name-input` → `#sign-in`). `{ page, uid, errors, consoleErrors }`를 돌려준다. 두 사람이 필요한 기능(커피챗, 오픈채팅)은 같은 브라우저에서 `newUser`를 두 번 부른다. 이메일은 실행마다 달라야 한다 (`alice-${run}@example.com`).
- `geo`: 체크인은 장소 150m 안이어야 앱이 허락한다. 장소 좌표로 `geo`를 준다. 기본값은 연남동 `YEONNAM`.
- `fsGet('users/<uid>')`: 에뮬레이터 owner 토큰으로 규칙을 건너뛰고 저장된 문서를 읽는다. 부수 효과 확인용이며, 조작에는 쓰지 않는다.
- `shot(page, dir, name)`: 스크린샷.

선택자 원칙: 접근성 이름(`getByRole('button', { name: '프로필' })`), 화면 문구, placeholder를 쓴다. 좌표나 DOM 순서는 쓰지 않는다. 헤더 아이콘 버튼 이름은 `받은 요청`, `채팅`, `프로필`, `로그아웃`이다. 언어 기본값은 한국어이고, 버튼 문구는 `t('한국어', 'English')`의 한국어 쪽이다.

## Evidence

- 위치: `.verify-evidence/<runId>/<journey>/` (git 무시). 정리(cleanup)해도 남는다.
- 시나리오마다 남기는 것: 조작 전후 스크린샷, `result.json`(pass, summary, 저장된 값, `uncaughtErrors`, `consoleErrors`).
- 증명 기준:
  - 실제 사용자 경로만 쓴다. 상태를 직접 심거나 테스트 전용 경로로 우회하지 않는다. 로그인도 팝업으로 한다.
  - 화면만 보지 않는다. 행동과 그 결과를 둘 다 남기고, 저장된 데이터(`fsGet`)로 부수 효과를 확인한다.
  - 저장 후 다른 화면에서 다시 열어 값이 남아 있는지 본다.
  - 실패 판정은 기대한 저장 값과 `pageerror`(처리되지 않은 예외)로 한다. `console.error`는 증거로만 남긴다. React 개발 모드 경고가 섞이기 때문이다.
- 외부 경계: 지도 타일과 Google Places(카페 검색·상세)는 진짜 Google API를 부른다 (`.env` 키, 과금 가능). 이것만 가짜로 바꾸지 않은 외부 시스템이다. Firebase는 전부 에뮬레이터다.

## Cleanup

```sh
.claude/skills/verify-matcha/scripts/cleanup.sh
```

`.verify-run/*.pid`에 적힌, 우리가 띄운 프로세스와 그 자식(Firestore 에뮬레이터 java)만 끈다. 이름으로 죽이지 않는다. 에뮬레이터 데이터는 메모리에만 있어 함께 사라진다. `.verify-evidence/`는 지우지 않는다. 실패한 실행 뒤에도 반드시 실행한다.

## Helpers

| 스크립트 | 하는 일 |
|---|---|
| `scripts/setup.sh` | playwright-core를 `.deps/`에 설치 (한 번) |
| `scripts/launch.sh` | 에뮬레이터 + 에뮬레이터 모드 앱을 띄우고 준비될 때까지 기다림 |
| `scripts/doctor.sh` | 읽기 전용 상태 점검 |
| `scripts/drive.mjs <journey> [runId]` | 시나리오 실행, 증거 저장, 통과 0 / 실패 1 |
| `scripts/lib.mjs` | 시나리오용 공통 함수 (위 Drive) |
| `scripts/cleanup.sh` | 우리가 띄운 것만 정리, 증거는 남김 |
