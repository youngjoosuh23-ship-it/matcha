# 오픈채팅

카페마다 여러 명이 들어가는 대화방. 방 만들기와 참여는 그 장소에 체크인해 있어야 한다. 방 목록에는 방장 닉네임과 uid 앞 4자리가 보인다.

## Sub-features

- `room-create`: 카페 시트 오픈채팅방 섹션의 `방 만들기` (설명 입력: `이 방에서 뭘 하나요? …`).
- `room-join-send`: 다른 사람 방에서 `참여하기` → 바로 메시지 보내기.
- `room-photo`: 사진 보내기 (Storage `openRooms/{방}/{내 uid}/`).
- `room-leave`: 방 나가기.
- `room-list-tag`: 같은 닉네임의 방이 uid 표시로 구분됨.

## How to get to it (user POV)

- 카페 시트 → 아래쪽 `오픈 채팅방`(접힘)을 펼침 → `방 만들기` 또는 방 줄의 `참여하기`. 들어간 방은 헤더 `채팅`에도 나온다.

## Driving it with drive.mjs

Preconditions: doctor healthy. 두 사용자 모두 같은 카페에 `cafe-check-in`. Google Places 필요.

- **만들기.** A: 카페 시트에서 `방 만들기` → 설명 입력 → 만들기. `fsGet('openRooms/<placeId>_<uidA>')`의 `members == [uidA]`.
- **참여하고 바로 보내기.** B: 같은 시트에서 A 방의 `참여하기` → 열린 창의 `getByPlaceholder('메시지 입력...')`에 글 → 보내기. 화면에 "보내지 못했어요"가 뜨지 않고, A 화면에도 글이 보인다. 2026-12-03에 고친 회귀(참여 직후 첫 메시지 거절)를 잡는 경로다.
- **본문이 방 문서에 없는지.** `fsGet('openRooms/<id>')`에 `lastMessage`가 없고 `lastMessageAt`만 있다.
- **증거.** 양쪽 스크린샷, 방 문서와 `openRooms/<id>/messages` (owner 토큰 REST로 목록).

## Gotchas

- 참여는 카페 시트와 헤더 `채팅` 두 곳에서 방을 열 수 있다. 둘 다 확인한다 (예전에 카페 시트 경로만 깨졌다).
- 메시지 쓰기는 두 번이다 (메시지 추가, 방 `lastMessageAt` 갱신). 두 번째가 거절되면 메시지는 저장됐는데 화면은 실패를 보여 준다.
