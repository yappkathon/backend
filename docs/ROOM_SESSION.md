# 01–03 방 생성과 초대 링크 재방문

[PRD 01–03](PRD.md), [D1](GAME_RULES.md), [API 2–3절](API.md)에 따라 방별 세션을 확인한다. [DESIGN V2](DESIGN.md)에 따라 03은 방장 닉네임과 예산만 공개한다.

## 로컬 실행

기본 로컬 모드와 Vercel 미리보기는 브라우저 저장소를 사용한다. 이 모드에서 게임용 방 API는 404를 반환한다. 실제 세션을 확인하려면 **로컬 Supabase**에 [테이블](../supabase/migrations/20261219060000_game_tables.sql), [방 함수](../supabase/migrations/20261219070000_room_session.sql), [초대 정보 최소화](../supabase/migrations/20261219081000_invite_privacy.sql)를 파일명 순서대로 적용한다. 로컬 프로젝트의 URL과 서버 키를 `.env.local`의 `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SECRET_KEY`에 설정하고 `DATA_SOURCE=supabase`로 실행한다. Vercel 운영 배포에서는 기본적으로 DB를 사용한다. 세 기능과 마이그레이션을 모두 반영하기 전까지 미리보기를 유지하려면 명시적으로 `DATA_SOURCE=mock`을 설정한다. 운영 키는 Vercel Production 전용 Secret으로 등록한다.

```sh
pnpm dev --hostname 127.0.0.1 --port 3001
```

## 입장과 재방문

| 화면 | 요청 | 처리 |
| --- | --- | --- |
| 01 → 02 | `POST /api/rooms`에 `{"nickname":"민지","budget":20000}` 전송 | 방과 방장 생성 후 201로 `roomId`, `inviteCode`, `participantId` 반환. 04로 이동 |
| 03 | `GET /api/invites/{inviteCode}` | 200으로 `hostNickname`, `budget`만 반환. 초대가 없으면 404 |
| 03 → 05 | `POST /api/rooms/join`에 `inviteCode`, `nickname` 전송 | 신규 입장은 201로 `roomId`, `participantId` 반환. 중복 이름은 409 `nickname_taken`, 추첨 후 신규 입장은 409 `room_closed` |
| D1 | 유효한 해당 방 쿠키로 같은 입장 요청 | 200으로 기존 두 ID를 반환. 닉네임·세션·인원은 그대로 유지 |

변경 요청은 같은 출처에서 JSON으로 보낸다. 닉네임은 앞뒤 공백 제거·NFC 정규화 후 1~20자, 예산은 1~9007199254740991원 정수다. 방 생성 시 무작위 초대 코드를 생성하고 충돌 시 최대 다섯 번까지 시도한다. 입장 함수는 방 행을 먼저 잠근 뒤 세션과 입장 가능 여부를 다시 확인한다.

[서버 모듈](../src/lib/server/game.ts)은 방 생성과 신규 입장 성공 시 `anti-santa-{roomId}` 쿠키를 설정한다. 쿠키는 HttpOnly, SameSite=Lax, Path=/이며 프로덕션 빌드에서 Secure를 적용한다. DB에는 토큰의 SHA-256 해시만 저장한다. `readSession`은 쿠키를 읽어 해시를 만들며 **참여자 확인은 함수 안에서 방 ID와 해시를 함께 조회할 때** 이루어진다. 다른 개인 API도 `roomRpc`로 이 두 값을 전달하고 DB에서 소속과 권한을 확인한다.

[초대 페이지](../src/app/join/[code]/page.tsx)는 입장 폼을 그리기 전에 서버에서 초대 코드에 해당하는 방을 조회하고, 쿠키가 있으면 `game_reentry`로 현재 경로를 확인한다. 공개 초대 API와 같은 조회 함수를 쓰되 개인 진행 정보는 공개 응답에 넣지 않는다. 입장 성공 직후에도 이 경로를 다시 열어 다른 탭에서 먼저 입장한 경우까지 처리한다.

| 상태 | `/rooms/{roomId}` 뒤 경로 |
| --- | --- |
| 추첨 전 · 취향 미작성 / 작성 | 05 `/profile` / 04 기본 경로 |
| 추첨 후 · 추리 미제출 / 제출 | 07 `/activity` / 13 `/waiting` |
| 공개 후 | 14 `/results`. 확인 전후 정답 공개 여부는 결과 화면에서 별도 처리 |

## 검증

- [SQL 테스트](../supabase/tests/room_session.sql)는 빈 로컬 DB에 위 세 마이그레이션을 적용한 뒤 실행한다. 예를 들어 로컬 Supabase 기본 포트에서는 `psql -X -h 127.0.0.1 -p 54322 -U postgres -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/room_session.sql`을 사용한다. 방장 생성 실패 시 롤백, 브라우저 역할 실행 권한, 중복 입장, 타 방 쿠키, 다섯 복귀 경로와 인원 유지를 검사하고 테스트 데이터를 롤백한다. 진행 상태는 테스트에서 직접 설정한다.
- 01–03에서 예산 1원으로 방을 만들고, 별도 브라우저에서 초대 링크를 연다. 방장과 같은 닉네임으로 입장 시 입력이 남는지 확인하고 새 닉네임으로 입장한다. 쿠키가 없는 브라우저에서는 기존 닉네임으로 복구할 수 없어야 한다.
- D1은 같은 브라우저에서 서로 다른 두 방의 링크를 번갈아 열어 확인한다. 방마다 쿠키가 분리되고 인원이 늘지 않아야 한다. 추첨 후에는 기존 브라우저만 복귀할 수 있다. 공개 초대 응답과 입장 폼에는 참여 인원·참여자 ID·명단·개인 상태가 없어야 한다.

04–05는 [방 조회와 취향 저장](ROOM_PROFILE.md), 06은 [추첨과 역할 확인](DRAW.md)을 따른다. 07·08은 [활동 화면 연동 PR #48](https://github.com/yappkathon/backend/pull/48)의 방·개인 API에서 세션을 확인한다. D1은 초대 링크로 복귀할 때의 기본 경로다. 추리를 제출한 참여자도 공개 전에는 13 → 07 → 09로 이동해 늦게 받은 질문에 답하고 13으로 돌아올 수 있다.
