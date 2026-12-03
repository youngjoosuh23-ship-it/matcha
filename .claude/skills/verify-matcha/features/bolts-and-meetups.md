# 번개·모임

번개는 "지금 바로" 그 장소에 체크인한 사람끼리 모이는 짧은 만남(종료 ≤ 25시간), 모임은 "날짜 정해서" 여는 만남(28일 안 시작, 정원·대기열).

## Sub-features

- `bolt-open` / `bolt-join` / `bolt-leave`: 카페 시트 `번개 열기`, 번개 상세에서 참여·나가기.
- `meetup-create`: 카페 시트 `모임 만들기`.
- `meetup-join-waitlist`: 정원이 차면 대기, 누가 나가면 대기 1번이 확정.
- `meetup-host`: 호스트의 수정, 참가자 제외, 모임 취소.

## How to get to it (user POV)

- 카페 시트 하단 `번개 열기` / `모임 만들기`. 시트의 `번개`·`모임` 목록에서 항목을 눌러 상세를 연다.
- 지도 오른쪽 위 `모임 필터·레이어`로 지도에서 모임을 거른다.

## Driving it with drive.mjs

Preconditions: doctor healthy. 번개는 그 카페에 `cafe-check-in`. Google Places 필요.

- **번개 열기.** A: `번개 열기` → 제목 입력(`예: 30분만 같이 수다 떨어요, 보드게임 한 판`) → 열기. `events/<id>.attendees == [uidA]`, `placeStats/<placeId>.totalEvents`가 1 늘었다.
- **참여.** B(같은 카페 체크인): 번개 상세에서 참여. `attendees`가 정확히 B 하나만 늘었다.
- **모임 대기열.** 정원 2로 모임을 만들고 세 명이 참가 → 세 번째가 대기. 두 번째가 나가면 세 번째가 확정 (`meetups/<id>.participantIds` 순서).
- **증거.** 상세 화면 스크린샷, 문서 값.

## Gotchas

- 번개는 개인 현재 위치(`custom_`)에서는 열 수 없다. 카페여야 한다.
- 번개에 참가하지 않은 사람은 이름 항목을 쓸 수 없다 (규칙). 화면에서 막히는지보다 규칙 테스트가 더 빠른 증명이다.
