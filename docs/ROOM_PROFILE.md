# 04 초대·대기실과 05 취향 프로필

[PRD 04–05](PRD.md)와 [모바일 설계](DESIGN.md)의 초대·준비 스타일을 유지한다. 화면은 V1의 56px 버튼을 사용한다. V2–V4 결정은 기존 검토 목록에 남긴다.

## 화면과 세션

- #15에서 만든 방별 HttpOnly 쿠키를 사용한다. 실제 방 주소는 `/rooms/{roomId}`, 취향 작성 주소는 `/rooms/{roomId}/profile`이다. 방 ID는 UUID다. 방장에게만 제공하는 초대 링크는 `/join/{inviteCode}`다.
- 04는 화면을 열거나 다시 보여 줄 때 즉시 조회한다. 화면이 보이는 동안 이전 조회가 끝난 뒤 3초마다 갱신한다. 취향 저장 후에도 04에서 새로 조회한다. 추첨 전에는 최소 인원과 취향 미작성 인원을 구분한다. 방장만 세 명 이상이 모두 작성했을 때 추첨할 수 있다.
- 05는 본인의 취향을 `GET /api/rooms/{roomId}/me`로 조회한다. 저장 응답이 끊기면 같은 경로로 다시 조회하여 입력한 세 값이 저장됐는지 확인한다.
- 실시간 추첨은 #17의 `POST /api/rooms/{roomId}/draw`와 06 역할 화면이 필요하다. 추첨이 끝나면 방장과 04에서 기다리던 참여자 모두 `/rooms/{roomId}/role`로 이동한다. 초대 링크를 다시 열 때는 [D1](GAME_RULES.md)의 개인별 복귀 규칙을 적용한다.
- 로컬에서 `DATA_SOURCE=supabase`로 설정하면 DB를 사용한다. 로컬 기본 설정과 Vercel 미리보기에서는 기존 브라우저 저장소 기반 화면을 사용한다. 미리보기에서는 같은 브라우저의 새 탭으로 참여하며 추첨은 비활성 상태다.

## API

[HTTP API](API.md)의 방 응답과 오류 형식을 사용한다. 두 요청 모두 방별 세션을 검사한다. 응답 헤더에는 `Cache-Control: private, no-store`를 설정한다.

| 요청 | 동작 |
| --- | --- |
| `GET /api/rooms/{roomId}` | 예산, 진행 상태, 본인 ID·방장 여부, 전체 인원·취향·선물·추리 집계, 명단을 같은 시점에 읽는다. 방장 응답에만 `inviteCode`가 있다. |
| `PUT /api/rooms/{roomId}/profile` | 같은 출처의 JSON 요청으로 본인의 취향만 저장한다. 세 항목 모두 앞뒤 공백을 뺀 후 1~200자다. 길이는 JavaScript 문자열 기준이다. 성공하면 `{"profileComplete":true}`를 반환한다. |

명단은 방장을 맨 앞에 두고 나머지는 입장 시각과 ID 순서로 정렬한다. 각 항목에는 `id`, `nickname`, `profileComplete`, `giftRegistered`만 담는다. 추리 제출 여부는 전체 건수로만 제공한다. 13에서 전원 선물과 추리가 완료되면 저장 상태가 playing인 동안에만 `ready_to_reveal`로 표시한다.

05 요청 본문 예시

```json
{"likes":"책","habits":"아침 산책","avoid":"없음"}
```

[마이그레이션](../supabase/migrations/20261219071000_room_profile.sql)의 `game_save_profile`은 방을 먼저 잠근 뒤 세션과 상태를 확인한다. 추첨 전 수정은 같은 행을 갱신한다. 추첨 후에는 409 `wrong_phase`로 거절한다. 입력 누락·공백·길이 초과·추가 필드는 400 `bad_request`로 거절한다.

## 로컬 검증

[DB 로컬 검증](DATABASE.md)의 PostgreSQL 17 임시 컨테이너에서 게임 테이블을 만든 뒤, 컨테이너가 종료되기 전에 다음 두 명령을 실행한다.

```sh
docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -1 -f - < supabase/migrations/20261219071000_room_profile.sql
docker exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres < supabase/tests/room_profile.sql
```

[SQL 테스트](../supabase/tests/room_profile.sql)는 브라우저 역할의 실행 권한 차단, 다른 방 세션 거절, 방장·참여자 응답 범위, 공백·길이 검증, 수정 후 집계, 추첨 후 수정 거절과 공개 전후 상태를 확인하고 롤백한다.

#15–17 통합 화면은 세 개의 독립된 브라우저 세션으로 확인한다.

1. 04에서 방장이 링크를 복사한다. 두 명일 때 최소 인원 안내가 나오고 방장의 추첨 버튼은 비활성화된다. 참여자에게 추첨 버튼과 초대 코드는 보이지 않는다.
2. 05에서 세 번째 참여자가 공백을 입력하면 저장할 수 없다. 두 명만 작성하면 04에 미작성 한 명이 표시된다.
3. 세 번째 참여자가 ‘없음’을 포함해 저장하고 다시 수정한다. 04에 복귀했을 때 완료 수가 3명으로 유지된다. 다른 탭에서 04를 다시 열면 즉시 반영된다.
4. 방장이 추첨하면 04에서 기다리던 전원이 06으로 이동한다. 추첨 전 열어 둔 05에서 저장해도 기존 취향을 덮어쓰지 않는다.

화면에서 저장한 취향을 다시 읽으려면 [개인 조회 함수](../supabase/migrations/20261219071500_me.sql)도 적용한다. 이 함수와 `GET /api/rooms/{roomId}/me`는 #17과 공유한다.
