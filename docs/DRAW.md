# PRD 04–06 · 배정과 비밀 역할

[게임 규칙 D2·D3](GAME_RULES.md) · [HTTP API](API.md) · [DB 잠금 순서](DATABASE.md) · [화면 요구사항](PRD.md)

## 04 추첨

방장은 같은 출처에서 방별 쿠키와 함께 `POST /api/rooms/{roomId}/draw`에 JSON `{}`를 보낸다. 성공 응답은 `{"status":"playing"}`이다. [추첨 함수](../supabase/migrations/20261219072000_draw.sql)는 입장·프로필 저장과 같은 방 행을 먼저 잠근 뒤 세션, 방장 권한, 진행 단계, 3명 이상, 취향 전원 작성을 확인한다.

- 잘못된 세션은 401 `session_required`, 일반 참여자는 403 `forbidden`이다. 추첨 후 재요청, 인원 부족, 취향 미완료는 각각 409 `wrong_phase`, `too_few_players`, `profiles_pending`이다.
- D2에 따라 받는 사람 배열을 Fisher–Yates로 섞고 본인이 하나라도 있으면 전체 배열을 다시 섞는다. A ↔ B처럼 두 사람이 서로 주는 경우는 그대로 둔다.
- D3에 따라 각 사람의 역할을 독립적으로 절반의 확률로 뽑는다. 한 종류만 나오면 매칭을 유지하고 역할만 전원 다시 뽑는다. 각 단계에서 100회 실패하면 전체를 롤백하고 500 `internal`을 반환한다.
- 배정 N건을 한 번에 저장하고 방 상태를 전환한다. 응답이 끊겼다면 04에서 방 상태를 먼저 조회한다. 이미 시작했다면 06으로 이동한다.

## 05–09·12 개인 응답

`GET /api/rooms/{roomId}/me`는 [개인 조회 함수](../supabase/migrations/20261219071500_me.sql)에서 방별 세션으로 본인을 찾고 한 번의 조회로 아래 필드만 돌려준다. 화면에서는 [MeState](../src/lib/game.ts)를 사용한다.

| 필드 | 내용 |
| --- | --- |
| `profile` | 본인 취향 `{likes, habits, avoid}` 또는 미작성 시 null |
| `outgoing` | 내 `role`, `receiver: {nickname, profile}`, 내가 보낸 `questions`와 받은 `answers` |
| `incoming` | 받은 `questions`, 내가 답했는지 나타내는 `answered`만 제공 |
| `giftRegistered`, `guessSubmitted` | 내 선물·추리 제출 여부만 제공 |

추첨 전에는 두 관계가 모두 null이다. 문답은 각각 원문 세 개 또는 null이다. 상호 배정에서도 `incoming`은 발신자를 식별하는 정보나 역할을 담지 않는다. 방장도 배정표나 역할별 인원수를 받을 수 없다.

## 06 확인과 검증

- 실제 방에서는 `/rooms/{roomId}/role`에서 방 예산 및 본인 역할·선물할 친구의 닉네임과 취향을 확인한다. 역할 배정 전에는 대기 안내 후 재조회한다. ‘질문 고르기’는 08 `/questions`, ‘내 활동 보기’는 07 `/activity`로 이동한다.
- 로컬 모의 모드에서는 `/rooms/SOLO24/role`로 개인 화면 예시를 볼 수 있다. 전체 시연 방과 세션 데이터는 사용하지 않는다.
- [DESIGN](DESIGN.md)의 06 기존 노드 `4:1855`는 현재 파일에서 사라졌다. Page 1의 06 프레임 `58:45`를 기준으로 검은 배경과 56px 버튼, 취향 카드 색상 `#232323`을 적용했다. 산타 그림 `58:644`는 4배수 480 × 544px로 내보내 120 × 136px로 표시한다. V1 스타일 통일은 팀 검토 대상으로 유지한다.
- 격리된 PostgreSQL 17에 마이그레이션을 순서대로 적용한 후 [draw.sql](../supabase/tests/draw.sql)을 실행한다. 두 브라우저 역할의 실행 권한, 추첨 조건, D2 상호 배정, D3 전원 good → 전원 anti → 3대1 재추첨, 중복 차단, 개인 응답 필드와 문답 방향을 확인하고 롤백한다.

## 01–06 HTTP 통합 테스트

#15·#16·#17을 함께 적용한 코드와 **테스트 전용 로컬 DB**를 사용한다. 이 테스트는 방을 생성하고 추첨까지 확정한다. 운영 DB를 연결한 서버에서는 실행하지 않는다.

1. 로컬 Supabase에 `supabase/migrations/`의 마이그레이션을 파일명 순으로 적용한다.
2. `.env.local`에 로컬 프로젝트의 `NEXT_PUBLIC_SUPABASE_URL`과 `SUPABASE_SECRET_KEY`를 지정하고 `DATA_SOURCE=supabase`를 설정한다.
3. `pnpm dev --hostname 127.0.0.1 --port 3001`을 실행한 뒤 별도 터미널에서 `pnpm exec node --test tests/room-flow.mjs`를 실행한다.

[통합 테스트](../tests/room-flow.mjs)는 같은 출처 검사, 방별 세션 분리, 3인 입장·프로필 수정, 동시 추첨 한 건 성공과 한 건 거절, 추첨 후 입장·수정 거절, 응답 필드와 배정 결과를 검사한다. 07과 08 화면이 아직 없는 경우 각 경로에서 진행 안내를 확인할 수 있다.
