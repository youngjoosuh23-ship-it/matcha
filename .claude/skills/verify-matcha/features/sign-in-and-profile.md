# 로그인·프로필

Google 계정으로 로그인하고, 프로필(닉네임·찾는 것·링크드인 등)을 고쳐 저장한다. 공개 화면에는 닉네임만 보이고 실명·사진은 커피챗 수락 상대에게만 간다.

## Sub-features

- `sign-in`: 필수 동의 3개 → `Google로 시작하기` → Google 팝업 로그인. 처음이면 `users/{uid}`가 생긴다.
- `profile-nickname`: 닉네임을 바꿔 저장하면 `users/{uid}.nickname`이 바뀐다.
- `profile-sync`: 저장할 때 체크인 중이면 `checkins/{uid}`의 공개 프로필, 들어가 있는 오픈채팅방의 내 이름·사진도 바뀐다.
- `sign-out`: 헤더 `로그아웃`.

## How to get to it (user POV)

- 첫 화면에서 동의 체크 3개를 하고 `Google로 시작하기`를 누른다.
- 로그인 후 헤더의 프로필 버튼(원형 사진)을 누른다. `내 정보` 탭의 `프로필`에 닉네임 칸이 있다. 아래 `저장하기`.

## Driving it with drive.mjs

Preconditions: doctor healthy.

- **로그인.** `newUser(b, { email: 'alice-<run>@example.com', name: 'Alice Kim' }, dir)`. 헤더 `프로필` 버튼이 보이면 로그인 완료. `fsGet('users/<uid>')`가 문서를 돌려준다.
- **닉네임 저장.** `getByRole('button', { name: '프로필' })` → `getByPlaceholder('예: 연남동 디자이너')`에 값 입력 → `getByRole('button', { name: '저장하기' })`. 패널이 닫히면 저장 끝.
- **다시 열어 확인.** `프로필`을 다시 눌러 같은 칸의 값을 읽는다. `fsGet`의 `nickname`과 같아야 한다.
- **증거.** `node .claude/skills/verify-matcha/scripts/drive.mjs profile-nickname` → `.verify-evidence/<runId>/profile-nickname/`에 스크린샷 3장과 `result.json`.

## Gotchas

- 에뮬레이터 팝업은 스크립트가 붙기 전에 누르면 클릭이 무시된다. `newUser`는 `waitForLoadState('networkidle')` 뒤에 누른다.
- 에뮬레이터 계정에는 사진이 없다. 프로필 패널이 `<img src="">`를 그려서 React가 `An empty string ("") was passed to the src attribute` 경고를 두 번 낸다. 기능 실패가 아니어서 `consoleErrors`에만 남는다 (사진 없는 실제 사용자도 같은 경고).
- 닉네임 칸에는 `<label>`이 연결돼 있지 않아 이름으로 못 찾는다. placeholder로 찾는다.
- `profile-sync`는 체크인이 있어야 확인된다. check-in.md의 `custom-check-in` 뒤에 닉네임을 바꾸고 `fsGet('checkins/<uid>').userName`을 본다.
