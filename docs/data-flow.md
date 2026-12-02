# 데이터 처리 구조

말차가 어떤 데이터를 어디에 저장하고, 누가 볼 수 있고, 언제 지우는지 정리한 문서예요.
기준: 2026-12-02. 규칙 원본은 [firestore.rules](../firestore.rules)예요.

## 원칙

1. **공개 화면에는 닉네임만 보여요.** 실명, 사진, 링크드인은 커피챗을 수락한 상대에게만 공개돼요.
2. **누가 어디 있는지는 그 자리에 있는 사람만 알아요.** 지도에는 장소별 인원 수만 나오고, 체크인한 사람 목록은 같은 장소에 체크인한 사람만 볼 수 있어요. 체크인은 장소 150m 안에서만 돼요.
3. **위치와 대화는 하루 안에 지워요.** 만료 시각이 지나면 Firestore TTL이 자동으로 삭제해요.
4. **규칙이 강제해요.** 앱 코드가 아니라 보안 규칙이 만료 시각, 필드, 권한을 검사해요. 그래서 앱을 고쳐 써도 우회할 수 없어요.

## 1. 커피챗 한 번의 데이터 흐름

```mermaid
sequenceDiagram
    actor A as 신청자
    actor B as 상대
    participant PN as pins
    participant CK as checkins
    participant RQ as chat_requests
    participant CH as chats
    participant MS as chats/…/messages
    participant CD as users/…/cards

    A->>A: GPS로 장소 150m 안인지 확인
    A->>CK: 체크인 (닉네임·직군·찾는 것)
    A->>PN: 익명 핀 (장소·만료 시각만, 같은 batch)
    Note over PN: 누구나 읽기 → 지도의 "N명"<br/>1시간 뒤 TTL 삭제
    Note over CK: 같은 장소에 체크인한 사람만 읽기<br/>1시간 뒤 TTL 삭제
    A->>RQ: 커피챗 신청 (닉네임만)
    Note over RQ: 두 사람이 같은 장소에 체크인해 있을 때만<br/>두 사람만 읽기, 30분 뒤 TTL 삭제
    B->>RQ: 수락
    B->>CH: 채팅방 생성 (수락한 요청이 있을 때만)
    Note over CH: 이때부터 실명·사진·링크드인 공개<br/>두 사람만 읽기, 24시간 뒤 TTL 삭제
    A->>MS: 메시지
    Note over MS: 채팅방과 같은 시각에 TTL 삭제
    A->>CD: 명함 보내기 (B의 명함함)
    Note over CD: B만 읽기·삭제<br/>B가 지울 때까지 남음
```

## 2. 누가 무엇을 보나

```mermaid
flowchart LR
    subgraph pub["로그인한 모든 사람"]
        P1[장소별 체크인 인원 수 · 익명]
        P2[모임·번개 참가자의 닉네임 · 직군 · 찾는 것]
    end
    subgraph here["같은 장소에 체크인한 사람만"]
        H1[지금 여기 있는 사람의 닉네임 · 직군 · 찾는 것]
    end
    subgraph acc["커피챗을 수락한 상대만"]
        R1[실명 · 사진]
        R2[링크드인]
        R3[대화 내용]
    end
    subgraph card["명함을 받은 사람만"]
        C1[실명 · 직군 · 링크드인 · 이메일]
    end
    subgraph own["본인만"]
        O1[프로필 원본 users/uid]
        O2[받은 명함함]
    end
    pub -->|"150m 안에서 체크인"| here
    here -->|커피챗 수락| acc
    acc -->|명함 보내기| card
```

## 3. 저장 위치와 보관 기간

| 데이터 | 위치 | 볼 수 있는 사람 | 지워지는 때 | 삭제 방법 |
|---|---|---|---|---|
| 프로필 | `users/{uid}` | 본인 | 계속 보관 | — |
| 받은 명함 | `users/{uid}/cards/{보낸uid}` | 받은 사람 | 받은 사람이 지울 때 | 직접 삭제 |
| 체크인 (위치) | `checkins/{uid}` | 같은 장소에 체크인한 사람 | 1시간 뒤 | TTL `expiresAt` |
| 지도 핀 (익명) | `pins/{랜덤ID}` | 로그인한 사람 (장소·인원만) | 1시간 뒤 | TTL `expiresAt` |
| 커피챗 신청 | `chat_requests/{id}` | 두 사람 | 30분 뒤 | TTL `expiresAt` |
| 1:1 채팅방 | `chats/{id}` | 두 사람 | 24시간 뒤 | TTL `expiresAt` |
| 1:1 메시지 | `chats/{id}/messages` | 두 사람 | 채팅방과 같은 시각 | TTL `expiresAt` |
| 오픈채팅방 | `openRooms/{placeId_uid}` | 로그인한 사람 | 방장이 지우거나 마지막 사람이 나갈 때 | 직접 삭제 |
| 오픈채팅 메시지 | `openRooms/{id}/messages` | 방 참가자 | 24시간 뒤 | TTL `expiresAt` |
| 번개 | `events/{id}` | 로그인한 사람 | 끝나는 시각 (최대 25시간) | TTL `endAt` |
| 모임 | `meetups/{id}` | 로그인한 사람 | 만든 뒤 최대 29일 | TTL `purgeAt` |
| 마킹 | `marks/{id}` | 작성자 + 공유 대상 | 작성자가 지울 때 | 직접 삭제 |
| 신고·추천 | `feedback/{id}` | 보낸 사람·받은 사람 | 계속 보관 | — |
| 장소 통계 | `placeStats/{placeId}` | 로그인한 사람 | 계속 보관 (숫자만, 개인정보 없음) | — |
| 채팅 사진 | Storage `chats/`, `openRooms/` | 참가자 | 올린 지 1일 뒤 | Storage 수명 주기 규칙 |

## 4. 자동 삭제가 동작하는 방식

```mermaid
flowchart TD
    W[앱이 문서 저장] --> R{보안 규칙 검사}
    R -->|만료 시각 없음 / 너무 늦음| X[저장 거부]
    R -->|만료 시각 OK| S[(Firestore)]
    S --> T[TTL 정책이 만료 시각 확인]
    T -->|지남| D[삭제 · 보통 24시간 안]
    U[사진 업로드] --> G[(Cloud Storage)]
    G --> L[수명 주기 규칙: 1일 경과]
    L --> D2[삭제]
```

- TTL은 **만료 시각 필드가 있는 문서만** 지워요. 그래서 메시지는 규칙에서 `expiresAt`을 필수로 받아요.
- 부모 문서를 지워도 하위 컬렉션은 남아요. 그래서 메시지에도 채팅방과 같은 만료 시각을 따로 넣어요.
- TTL 삭제는 만료 직후가 아니라 **보통 24시간 안에** 실행돼요. 그동안은 화면에서만 숨겨져요.

### 설정 위치

| 설정 | 위치 |
|---|---|
| TTL 정책 7개: `checkins`, `pins`, `chat_requests`, `chats`, `messages` (`expiresAt`), `events` (`endAt`), `meetups` (`purgeAt`) | Google Cloud 콘솔 → Firestore → `ai-studio-…` → TTL |
| 채팅 사진 삭제 (접두사 `chats/`, `openRooms/`, 1일) | Google Cloud 콘솔 → Cloud Storage → 버킷 → 수명 주기 |
| 보안 규칙 | [firestore.rules](../firestore.rules), 테스트: [test-firestore-rules.mjs](../scripts/test-firestore-rules.mjs) |

## 5. 규칙이 막는 것

| 공격 | 막는 규칙 |
|---|---|
| 남의 프로필 읽기 | `users` 본인만 읽기 |
| 원격으로 누가 어느 카페에 있는지 보기 | 체크인 목록은 같은 장소에 체크인한 사람만, 지도는 익명 인원 수만 |
| 원격 커피챗·명함 교환 | 신청은 두 사람이 같은 장소에 체크인해 있을 때만 |
| 커피챗 요청 조작 | 받은 사람만 대기 중인 요청을 수락·거절, 다른 필드 변경 불가 |
| 지도 핀 위조 | 핀은 내 체크인과 같은 batch로, 장소·만료 시각이 일치해야 생성 |
| 가짜 채팅방을 만들어 메시지·명함 보내기 | 채팅방은 요청을 받은 사람이 수락한 경우에만 생성 |
| 채팅방에 다른 사람 끼워 넣기, 상대 이름 바꾸기 | 참가자는 자기 이름·사진·링크만 수정 |
| 남의 채팅방에 메시지 쓰기 | 참가자만 메시지 작성 |
| 메시지·체크인 영구 보관 | 만료 시각 필수, 상한 검사 |
| 명함에 피싱 링크 넣기 | 링크드인 주소와 https 사진만 허용 |

## 알려진 한계

- 150m 거리 확인은 앱에서만 해요. 보안 규칙은 GPS를 볼 수 없어서, GPS를 조작하면 원격 체크인이 가능해요. 파트너 카페가 생기면 일정 시간마다 바뀌는 매장 QR로 강화할 수 있어요.
- 커스텀 위치 체크인의 지도 핀은 좌표를 약 100m 단위로 흐려서 공개해요.
- Storage 보안 규칙이 `(default)` 데이터베이스를 참조해요. 이 앱의 데이터는 `ai-studio-…` 데이터베이스에 있어서, 채팅 사진 업로드가 거부될 수 있어요. 확인이 필요해요.
- 오픈채팅방 문서 자체는 TTL이 없어요. 방장이 지우지 않으면 남아요. 닉네임만 들어 있어요.
