# 14 · 받은 선물과 개인별 산타 확인

[PRD 14](PRD.md)와 [API 4절](API.md)에 따라 `/rooms/{roomId}/results`에서 공개 단계를 구분한다. 서버는 방별 HttpOnly 쿠키의 해시와 방 ID로 참여자를 찾는다. 방장도 다른 사람의 정답을 조회할 수 없다.

| 동작 | 처리 |
| --- | --- |
| 방장이 공개하기 전 | 조회와 확인 모두 409 `wrong_phase`를 반환한다. 세션이 없거나 다른 방의 세션이면 401 `session_required`를 반환한다. |
| 공개 후 `GET /api/rooms/{roomId}/results` | 미확인 상태에서는 `stage: "gift"`, 받은 선물명과 내 예상만 반환한다. 상자를 누르면 [모션](RESULTS_PREVIEW.md)만 재생한다. |
| ‘산타 확인’ | `POST /api/rooms/{roomId}/results/confirm`에 `{}`를 보낸다. [DB 함수](../supabase/migrations/20261219080000_results.sql)가 본인의 첫 확인 시각만 기록하고 `stage: "answer"`로 응답한다. |
| 확인 후 새로고침·재방문·중복 확인 | 본인의 정답 단계를 다시 보여 준다. 실제 산타, 역할, 고른 이유, 정체와 역할의 정오, [네 가지 문구](GAME_RULES.md)가 포함된다. 다른 참여자의 단계는 그대로다. |

실제 방의 초기 HTML과 미리 불러온 페이지 데이터에는 개인 결과를 넣지 않는다. 화면이 열릴 때만 GET으로 결과를 요청하고, 조회와 확인의 응답에는 `Cache-Control: private, no-store`를 적용한다. 채점은 내가 **받는 배정**의 산타 ID와 역할을 각각 비교한다. [DESIGN V4](DESIGN.md)에 따라 확인 후의 배치는 팀 검토 대상으로 남긴다.

## 로컬 검증

- 로컬 PostgreSQL에 [게임 테이블](../supabase/migrations/20261219060000_game_tables.sql)과 위 DB 함수를 설치한 뒤 [SQL 테스트](../supabase/tests/results.sql)를 실행한다. 세션과 공개 조건, 첫 응답의 정확한 필드, 네 채점 조합, 독립적인 확인과 재요청을 검사하고 롤백한다.
- 실제 방을 검증할 때는 [세션 설정](ROOM_SESSION.md)에 따라 로컬 DB를 사용한다. 두 참여자의 브라우저를 분리해 13에서 방장이 공개하기 전과 후의 GET을 비교한다. 한 명만 산타를 확인하고 양쪽을 새로고침한다. 실제 산타의 닉네임, 선물 이유와 채점값이 확인한 사람에게만 보이는지 검사한다.
- 기본 미리보기의 `/rooms/SOLO24/results`는 API 명세의 민지 예시 한 건을 사용한다. 12에서 추리를 제출하면 같은 탭에서 고른 친구와 역할로 채점한다. 확인 뒤에만 서버에서 예시 정답을 받아 표시하며, 확인 여부는 해당 탭의 세션 저장소에만 남긴다. 새 브라우저 세션이나 `/rooms/SOLO24/activity?preview=fresh`에서 다시 시작할 수 있다.

[미리보기 회귀 테스트](../tests/results.mjs)는 Chrome과 로컬 서버가 필요하다. `pnpm build` 후 `pnpm start --hostname 127.0.0.1 --port 3026`으로 실행하고 다른 터미널에서 아래 명령을 사용한다.

```sh
qa=$(mktemp -d)
npm install --prefix "$qa" --ignore-scripts playwright-core@1.66.1
cp tests/results.mjs "$qa/"
node "$qa/results.mjs"
```

## 07–14 통합 검증

#48의 문답·선물과 #24·#25·#26의 추리·공개·결과가 모두 연결된 뒤 실행한다. [로컬 전용 설정](DRAW.md)에 따라 폐기 가능한 DB와 서버를 127.0.0.1의 3001 포트에서 실행하고 `pnpm exec node --test tests/room-flow.mjs tests/finish-room.mjs`로 검증한다. 테스트가 생성한 방은 DB에 남는다.

[4인 시나리오](../tests/finish-room.mjs)는 추첨 결과에 따라 네 가지 채점 조합을 만든다. 3/4 상태의 공개 거절, 추리 후 익명 문답, 동시 제출·공개, 개인 확인 전 HTML과 응답의 공개 범위, 확인 재시도와 다른 참여자의 단계 유지를 검증한다. 외부 추천 API는 호출하지 않는다.
