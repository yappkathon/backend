# 안티산타 데이터베이스 명세

Supabase Postgres용 **설계안**이다. 기준 커밋 `0c37c73`에는 Supabase 설정만 있고 게임 테이블과 시드는 없다. 실제 변경은 `supabase/migrations/`에서 관리한다. [게임 규칙](GAME_RULES.md)의 확정 정책 D1~D5를 반영했다.

## 1. 관계와 제약

한 방의 한 참여자는 한 번만 선물을 준다. 따라서 `(room_id, giver_id)`가 배정과 문답, 선물을 연결하는 키다. 받은 선물을 찾을 때는 `(room_id, receiver_id)`로 같은 배정을 찾는다.

```mermaid
erDiagram
    rooms ||--|{ participants : contains
    participants ||--o| profiles : writes
    participants ||--o| assignments : gives
    participants ||--o| assignments : receives
    assignments ||--o| exchanges : has
    assignments ||--o| gifts : has
    participants ||--o| guesses : submits
    participants ||--o{ guesses : suspected
```

아래에서 ID는 UUID, 시간은 `timestamptz`, 문자열은 `text`다. `?`만 NULL을 허용한다. 역할 두 필드는 `good`, `anti`만 허용한다. 방을 제외한 각 표의 첫 키는 `room_id`이며 모든 외래 키에 방을 포함한다.

| 테이블 | 기본 키 | 나머지 열 | 제약과 용도 |
| --- | --- | --- | --- |
| `rooms` | `id` | `invite_code`, `budget bigint`, `status`, `created_at`, `revealed_at?` | 초대 코드 UNIQUE. 예산 1~9007199254740991원. 상태는 waiting, playing, revealed만 저장. revealed일 때만 공개 시각 필수, 나머지는 NULL |
| `participants` | `room_id, id` | `nickname`, `is_host boolean`, `session_hash bytea`, `joined_at`, `confirmed_at?` | room_id → rooms.id. 방별 닉네임과 세션 해시 각각 UNIQUE. is_host가 참인 행에 room_id 부분 UNIQUE 인덱스 |
| `profiles` | `room_id, participant_id` | `likes, habits, avoid` | 참여자 참조. 세 값 모두 저장한 행만 존재 |
| `assignments` | `room_id, giver_id` | `receiver_id, role` | 양쪽 모두 참여자 참조. UNIQUE(room_id, receiver_id), giver_id ≠ receiver_id |
| `exchanges` | `room_id, giver_id` | `questions text[]`, `answers text[]?` | 배정 참조. 질문 전에는 행 없음. 답변 전에는 answers가 NULL |
| `gifts` | `room_id, giver_id` | `name, reason`, `from_candidate boolean` | 배정 참조. 추천 여부는 표시용이며 소유권이나 가격을 증명하지 않음 |
| `guesses` | `room_id, guesser_id` | `guessed_santa_id, guessed_role` | (room_id, guesser_id) → gifts(room_id, giver_id). 예상 산타는 같은 방 참여자. 본인 선택 금지 |

- 참여자 참조는 모두 `participants(room_id, id)`, 배정 참조는 `assignments(room_id, giver_id)`를 사용한다. 외래 키가 있어도 모든 사람이 배정됐는지는 추첨 트랜잭션에서 별도로 확인한다.
- **D2** — 같은 방의 A → B와 B → A는 서로 다른 배정이다. 두 ID의 순서를 무시하는 유일성 제약을 두지 않는다. 문답과 선물도 각 배정의 `giver_id`로 구분한다.
- 닉네임은 앞뒤 공백을 제거하고 NFC로 정규화한 뒤 대소문자를 구별해 비교하는 안이다. 예산 상한은 JSON과 JS에서 정수로 정확히 표현할 수 있는 범위로 제안한다. 추천 한도와 분리한다.
- 문답 배열은 1부터 시작하는 길이 3의 일차원 배열로 고정한다. NULL 원소와 공백뿐인 문장을 거부한다. 질문과 답변을 같은 인덱스로 연결한다. 길이 제한은 [API](API.md)에 맞춰 서버에서 확인한다.
- 기존 키의 첫 열로 방별 목록과 집계를 조회한다. 참여자 수, 완료 수, 채점 결과, 추천 후보는 별도 저장하지 않는다. 집계는 각각 방별 행 수를 계산해 조인으로 인한 중복을 피한다.
- **D5** — 연결 종료 시 참여자·배정·제출 행이나 방장 권한을 변경하지 않는다. 공개 조건은 추첨 당시 명단 전체를 기준으로 집계한다. 다시 시작할 때는 새 방 ID와 초대 코드를 발급한다.

## 2. 쓰기와 경합

하나의 변경은 서버에서 Postgres 함수 한 번으로 처리하는 안이다. 방 생성 외에는 해당 방 행을 `SELECT ... FOR UPDATE`로 먼저 잠그고, 동일 트랜잭션에서 세션·권한·상태를 다시 읽어 검사한다. 실패하면 전부 롤백한다. 외부 추천 호출 중에는 잠금을 잡지 않는다.

| 작업 | 트랜잭션 안에서 보장할 내용 |
| --- | --- |
| 생성·입장 | 방과 첫 방장을 함께 생성한다. 초대 코드 충돌 시 새 코드를 생성한다. 방별 쿠키 토큰의 해시와 room_id가 일치하면 기존 참여자를 반환하고 새 행을 만들지 않는다. 신규 입장은 waiting일 때만 허용한다. 중복 닉네임은 기존 행을 덮어쓰지 않는다. |
| 취향·추첨 | 취향은 waiting에서만 본인 행을 삽입 또는 갱신한다. 추첨 시 방장·최소 인원·전원 취향을 확인하고 N건 배정과 두 역할의 존재를 검증한 뒤 playing으로 바꾼다. 역할이 한 종류면 매칭을 유지하고 역할만 전원 다시 뽑는다. 중간 결과는 커밋하지 않는다. 입장이 먼저 끝나면 새 사람까지 검사하고 추첨이 먼저 끝나면 입장을 거절한다. |
| 문답 | playing에서 질문은 내 배정에 삽입한다. 답변은 receiver_id가 나인 배정을 찾아 answers가 NULL인 행만 갱신한다. 이미 등록된 질문은 덮어쓰지 않는다. 답변 갱신 행이 없으면 미도착과 중복을 구분한다. |
| 선물·추리 | playing에서 본인 키로 각각 삽입한다. 선물 선행 조건과 방 소속을 확인한다. 질문·답변·선물·추리의 사용자 수정과 삭제를 허용하지 않는다. 중복 제출은 원래 값을 유지하고 409로 반환한다. |
| 공개·확인 | 방장이 playing에서 두 집계를 재검증한 뒤 상태와 공개 시각을 함께 기록한다. revealed에서 본인 confirmed_at이 NULL일 때만 채운다. 재확인은 같은 결과를 반환한다. |

참여자 조회는 한 쿼리 또는 같은 스냅샷에서 상태와 집계를 읽는다. 브라우저의 테이블 직접 접근을 막기 위해 게임 테이블에 RLS를 켜고 `anon`, `authenticated`의 읽기·쓰기 권한을 제거한다. 변경 함수도 `PUBLIC`, `anon`, `authenticated`의 실행 권한을 회수하고 서버 역할에만 부여한다. 서버는 요청자별 허용 열을 명시한다. 세션 해시와 전체 배정표를 응답하지 않는다.

## 3. 팀원 시연 데이터의 변환 기준

[PR #5의 원본 JSON](https://github.com/yappkathon/backend/blob/8b5ab1306e22f09fb70107c0a46bd326b7f16a51/demo/demo-room.json)은 공개 직전 테스트 데이터다. 아래는 향후 개발용 시드로 옮길 때의 규칙이다.

| JSON | 변환 |
| --- | --- |
| `room`, `participants[]` | demo-room과 각 인물의 문자열 ID를 UUID로 일괄 대응한다. inviteCode는 SOLO24, budget은 20000. hostId와 isHost가 민지 한 명으로 일치해야 한다. profile은 profiles로 분리. name·speechStyle은 시연 설명에만 사용 |
| `assignments[]`, `qna[].items` | giverId와 receiverId 쌍이 같은지 검사한 뒤 문답을 순서대로 두 배열로 분리한다. role은 그대로 사용 |
| `gifts[]`, `guesses[]` | 각 배정과 선물의 두 ID를 대조한다. name·reason·fromCandidate를 저장하고 추리의 두 사람 ID를 변환한다. 각자 선물과 추리가 정확히 하나씩 있어야 한다. |
| `room.status` | playing으로 저장하고 G = Q = N = 4에서 ready_to_reveal을 계산한다. 공개와 개인 확인 시각은 모두 NULL |
| `aiRecommendations[]`, `expectedResults[]` | 각각 10의 모의 응답과 14의 정답 검증에 사용한다. 실제 채점은 배정과 추리에서 계산한다. |

시드 실행 시 개발용 세션을 각자 새로 발급한다. 인물 ID나 초대 코드로 로그인할 수 있는 경로를 운영 환경에 추가하지 않는다.
