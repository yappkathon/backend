# PRD 07–11 · 내 활동, 문답, 추천, 선물

[게임 규칙 D2·D4](GAME_RULES.md) · [HTTP API](API.md) · [배정과 개인 조회](DRAW.md) · [화면 요구사항](PRD.md)

## 화면과 데이터

07–11 화면은 주소의 방 코드로 실제 방과 미리보기를 구분한다. [ActivityRoom](../src/app/_activity/room.tsx)이 읽기를, [data.ts](../src/app/_activity/data.ts)가 쓰기를 맡는다.

| 방 코드 | 읽기 | 쓰기 |
| --- | --- | --- |
| roomId(UUID) | `GET R`의 예산, `GET R/me`의 `outgoing`·`incoming`·`giftRegistered`·`guessSubmitted` | 아래 네 경로 |
| SOLO24 | sessionStorage 시연 데이터. `?preview=fresh`, `?role=anti` 지원 | sessionStorage, 추천은 독립 `/api/recommend` |

- 화면을 열 때만 개인 상태를 읽고, 저장에 성공하면 다시 읽어 그린다. 추첨 전이면 대기실로 안내한다.
- 다른 기기에서 등록한 선물은 등록 여부만 표시한다. 선물 내용은 공개 전까지 서버에서 다시 보내지 않는다.
- D4: 409 `already_submitted`나 응답 끊김은 다시 보내지 않고 `GET R/me`로 저장 여부를 확인한다. 저장됐으면 성공으로 처리한다.

## 08–11 HTTP

모두 같은 출처의 JSON 요청과 방별 세션 쿠키가 필요하다. 받는 사람과 질문을 보낸 산타는 서버가 내 배정에서 정한다. [DB 함수](../supabase/migrations/20261219073000_activity.sql)는 방 행을 공유 잠금하고 `playing` 단계에서만 저장한다.

| 화면 | 요청 | 본문 | 성공 응답 | 거절 |
| --- | --- | --- | --- | --- |
| 08 | `POST R/questions` | `{questions: [3개]}` 각 200자 | `{sent: true}` | 중복 409 `already_submitted` |
| 09 | `POST R/answers` | `{answers: [3개]}` 각 300자 | `{answered: true}` | 질문 전 409 `questions_pending`, 중복 409 |
| 10 | `POST R/recommend` | `{}` | [API 1절](API.md)과 같은 추천 결과 | 답변 전 409 `answers_pending`, 범위 밖 400 `unsupported_budget`, 선물 후 409 `already_submitted`, 한도 초과 429 `rate_limited` |
| 11 | `POST R/gifts` | `{name, reason, fromCandidate}` 100·500자 | `{giftRegistered: true}` | 중복 409 `already_submitted` |

- 공통: 빈 문자열·개수 오류·모르는 키는 400 `bad_request`, 세션 없음·다른 방 쿠키는 401 `session_required`, 추첨 전·공개 후는 409 `wrong_phase`다.
- 질문과 답변은 앞뒤 공백만 빼고 말투와 문장부호를 그대로 저장한다. 답변은 질문을 보낸 산타의 문답 행에만 저장하며 응답에 산타 정보를 담지 않는다(D2).
- 선물은 문답이나 추천 없이도 등록할 수 있다. 추천 이유는 복사하지 않고 직접 쓴 이유만 받는다.

## 10 방별 추천

- `game_recommend_input`이 모델 호출 전에 단계, 선물 등록, 답변 세 개, 예산 5천~100만 원, 호출 한도를 확인한다. 통과하면 호출 한 건을 `recommend_calls`에 기록하고 역할·예산·상대 취향·문답 세 쌍만 돌려준다. 닉네임과 세션 정보는 모델에 보내지 않는다.
- **공유 호출량 제한**: 참여자별 시간당 10회, 서버 전체 시간당 300회. DB에 기록하므로 Vercel 인스턴스가 여러 개여도 같이 센다.
- 독립 `/api/recommend`는 운영(`VERCEL_ENV=production`)에서 DB를 쓸 때 404로 막는다. 로컬·미리보기·시연 스크립트에서는 그대로 쓴다.

## 검증

- [activity.sql](../supabase/tests/activity.sql): 4인 방(상호 배정 + 제삼자 방장)에서 실행 권한, 중복 제출, 질문 전 답변, D2 발신자 비공개, 답변 전달 방향, 추천 입력 구성과 닉네임 제외, 한도, 선물 후 추천 거절, 공개 후 쓰기 거절을 확인하고 롤백한다.
- #15·#16·#17과 함께 적용한 로컬 서버에서 4인 방 생성 → 입장 → 취향 → 추첨 → 08 → 09 → 10(실제 AI) → 11 → 07을 HTTP와 화면으로 확인했다. 운영 DB에는 실행하지 않는다.
