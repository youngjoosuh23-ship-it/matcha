# 커피챗 요청·채팅

같은 장소에 체크인한 사람에게 커피챗을 요청하고, 상대가 수락하면 1:1 채팅방(24시간)이 열린다. 수락 시 서로의 실명·사진·링크드인이 공개된다.

## Sub-features

- `request-send`: 카페 시트 `지금 있는 사람`에서 사람을 골라 `채팅 요청보내기`. 35분 안에 만료.
- `request-accept` / `request-decline`: 헤더 `받은 요청`에서 `수락하기` / `거절`. 거절 후 30분 재요청 쿨다운.
- `chat-message`: 채팅방에서 글·사진 보내기 (`메시지 입력...`).
- `card-exchange`: 채팅방에서 명함 보내기.
- `chat-end`: 만남 완료 → 채팅 종료.

## How to get to it (user POV)

- 두 사람이 같은 카페에 체크인 → A가 카페 시트에서 B를 눌러 요청 → B가 헤더 `받은 요청`에서 수락 → 둘 다 헤더 `채팅`에서 방을 연다.

## Driving it with drive.mjs

Preconditions: doctor healthy. 두 사용자 모두 같은 카페에 `cafe-check-in` (check-in.md). Google Places 필요.

- **요청.** A 화면 카페 시트에서 B의 닉네임을 누르고 `채팅 요청보내기`. `요청을 보냈어요!`가 보인다.
- **수락.** B: `getByRole('button', { name: '받은 요청' })` → `수락하기`. `fsGet('chat_requests/<id>').status == 'accepted'`, `fsGet('chats/<id>')`가 있고 채팅방 ID = 요청 ID.
- **메시지.** 두 사람 중 하나가 `getByPlaceholder('메시지 입력...')`에 글을 넣고 보낸다. 상대 화면에 같은 글이 보이고, `chats/<id>.lastMessageAt`이 서버 시각이다.
- **증거.** 양쪽 스크린샷, 요청·채팅 문서.

## Gotchas

- 수락은 "요청 수락"과 "채팅방 생성" 두 번의 쓰기다. 두 번째가 실패하면 요청만 수락된 채 남는다. 수락 뒤 `chats/<id>`가 실제로 있는지 반드시 본다.
- 사진이 lh*.googleusercontent.com이 아니면 앱이 빈 사진으로 보낸다 (`storablePhoto`). 에뮬레이터 계정은 사진이 없다.
