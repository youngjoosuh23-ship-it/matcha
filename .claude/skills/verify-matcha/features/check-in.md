# 체크인

지금 있는 장소에 1시간 동안 체크인한다. 체크인해야 그 장소의 사람에게 커피챗을 보내고, 번개를 열고, 오픈채팅에 들어갈 수 있다.

## Sub-features

- `custom-check-in`: 카페가 아닌 현재 위치에 체크인. 장소 ID가 `custom_…`, 지도에는 약 100m로 흐린 집 모양 핀.
- `cafe-check-in`: 카페 시트의 `체크인하기`. 장소 150m 안(+GPS 오차, 최대 100m)이어야 한다.
- `check-out`: 카페 시트의 `체크아웃`.
- `qr-check-in`: 매장 QR(`?checkin=<placeId>` 형태 링크)로 열면 자동 체크인. 아직 정리 안 됨.

## How to get to it (user POV)

- 현재 위치: 지도 오른쪽 아래 `더보기` → `현재 위치에 체크인` → 장소 이름 입력(선택) → `체크인하기`.
- 카페: 상단 `카페 이름으로 찾기` 검색, 또는 `이 지역 카페 보기` → 카페 핀 → 카페 시트 하단 `체크인하기`.

## Driving it with drive.mjs

Preconditions: doctor healthy. 카페 체크인은 Google Places가 응답해야 한다 (`.env` 키).

- **현재 위치 체크인.** `getByRole('button', { name: '더보기' })` → `getByText('현재 위치에 체크인')` → `getByPlaceholder('장소 이름 (예: 연남동 공유오피스)')`에 이름 → `getByRole('button', { name: '체크인하기' })`.
- **저장 확인.** `fsGet('checkins/<uid>')`: `isCustomLocation: true`, `expiresAt`이 지금부터 1시간 이내, `pinId`가 있고 `fsGet('pins/<pinId>')`가 있다.
- **카페 체크인.** `newUser(..., { geo: 카페 좌표 })`로 시작. 카페 시트를 열고 `체크인하기`. `checkins/<uid>.placeId`가 그 카페의 Google Place ID.
- **증거.** 체크인 전후 스크린샷, 두 문서의 값.

## Gotchas

- 150m 검사는 앱에서만 한다. 규칙은 GPS를 못 본다. 그래서 `geo`가 멀면 앱이 막는 것을 증명하는 것이지, 규칙이 막는 것이 아니다.
- `이 지역 카페 보기`와 카페 시트는 진짜 Google Places API를 부른다 (과금 가능). 응답이 없으면 실패로 보고하고 이유를 적는다.
- 체크인 문서는 `checkins/{uid}` 하나다. 다시 체크인하면 덮어쓴다.
