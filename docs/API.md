# 안티산타 HTTP API 명세

**1절은 main에 병합된 [PR #3](https://github.com/yappkathon/backend/pull/3)의 구현**이다. 2절부터는 게임 API 계약을 다룬다. [01–03 방 생성·초대와 D1 재입장](ROOM_SESSION.md)에서 설정과 검증 절차를 확인할 수 있다. 나머지 기능은 이슈별로 순차 연결한다. 상태와 공개 조건은 [게임 규칙](GAME_RULES.md), 저장 제약은 [DB 명세](DATABASE.md)를 따른다.

## 1. 구현된 독립 추천 API · 10

`POST /api/recommend`에 JSON을 보낸다. [Route Handler](../src/app/api/recommend/route.ts)와 [검증·추천 함수](../src/lib/recommend.ts)를 기준으로 한다. 같은 출처의 요청만 받으며 방이나 사용자 세션은 조회하지 않는다.

```json
{
  "role": "good",
  "budget": 20000,
  "profile": { "likes": "커피, 재즈", "habits": "늦잠, 알람 열 개", "avoid": "향이 강한 제품" },
  "answers": [
    { "question": "주말엔 보통 뭐 해요? ㅎㅎ", "answer": "침대에서 뒹굴어. 진짜 한 발짝도 안 나가." },
    { "question": "매일 반복하는 습관 있어요? ㅎㅎ", "answer": "알람 열 개 맞추고 마지막 거에 겨우 일어나." },
    { "question": "요즘 제일 필요한 게 뭐예요? ㅎㅎ", "answer": "아침에 딱 한 시간만 더 자는 거." }
  ]
}
```

| 입력 | 실제 검증 |
| --- | --- |
| `role`, `budget` | good 또는 anti, 5000~1000000 사이 정수(원) |
| `profile` | likes·habits는 필수. avoid는 누락·null이면 빈 문자열, ‘없음’도 허용. 각각 최대 200자 |
| `answers` | 1~3쌍. question은 최대 200자, answer는 최대 300자. 둘 다 필수 |

텍스트는 앞뒤 공백 제거 후 JS 문자열 길이로 검사한다. 잘못된 JSON과 검증 실패는 400 `bad_request`, 다른 출처의 요청은 403 `forbidden`, 같은 IP에서 1분에 20번을 넘으면 429 `rate_limited`(`Retry-After` 헤더 포함), 예상 밖의 예외는 500 `internal`이다. 400은 호출 횟수에 세지 않는다. 오류 형식은 5절과 같다.

**200 응답 예시**에는 [시연 데이터](https://github.com/yappkathon/backend/pull/5)에서 민지가 수현을 위해 받은 후보 세 개 중 선택한 한 개만 발췌했다. 실제 상품 가격은 쇼핑몰에서 확인한다.

```json
{
  "source": "ai",
  "keywords": ["침대귀신", "알람열개", "커피", "재즈"],
  "candidates": [
    {
      "name": "암막 커튼 세트",
      "reason": "아침에 한 시간만 더 자고 싶다는 바람을 채워주려 빛을 확실히 차단해 주는 암막 커튼을 준비했어요.",
      "basedOn": "아침에 딱 한 시간만 더 자는 거.",
      "priceMin": 10000,
      "priceMax": 20000,
      "searchQuery": "방한 암막 커튼",
      "searchUrl": "https://search.shopping.naver.com/search/all?query=%EB%B0%A9%ED%95%9C%20%EC%95%94%EB%A7%89%20%EC%BB%A4%ED%8A%BC",
      "source": "ai"
    }
  ]
}
```

- 응답의 `source`는 ai, fallback, mixed 중 하나다. 각 후보의 `source`는 ai 또는 fallback이다. `keywords`는 최대 5개이며 빈 배열도 가능하다. 예비 후보의 `basedOn`은 빈 문자열이다.
- **역할별 기준** — good은 친구의 답변 속 바람을 구체적으로 채우는 선물, anti는 답변을 비틀어 **맞춤형으로 쓸모없는 선물**이다(실제로 쓸모 있는 장난 선물 제외, #21 결정).
- **상품 목록** — 서버의 역할별 목록(`src/lib/recommend.ts`의 `CATALOG`, good 30개·anti 24개)에서 고를 수 있는 상품만 남겨 그 이름을 모델에 보낸다. 응답 스키마의 `name`도 이 이름들로 제한하고(enum), 서버가 한 번 더 목록과 맞춰 본 뒤 최대 3개를 남긴다. 모델은 상품을 고르고 `reason`·`basedOn`·`keywords`만 쓴다. 가격과 검색어는 목록의 값이다. 2026-12-19 쿠팡·G마켓에서 일부 상품의 판매 사례를 확인했다. 실시간 가격·재고는 조회하지 않는다.
- 키 누락, 호출 실패, 후보 부족 시 같은 목록의 앞쪽 상품으로 채운다. 예비 후보는 가격 하한이 예산 이하인 것만 쓰고 상한을 예산으로 자른다. 최저 예산 5000원, 제외 없음, 키 없음이면 good은 수면 양말·핫팩·립밤, anti는 애완돌·미니 손·점보 연필 세 개다. 피하고 싶은 선물이 예비 목록과 많이 겹치면 **200이어도 0~2개**가 올 수 있다.
- **후보 검사** — `basedOn`은 공백·문장부호를 뺀 뒤 likes·habits·답변 중 하나에 실제로 들어 있어야 한다(2자 이상). 이름은 이번 요청에 보낸 상품 목록에 있어야 하고, AI 후보를 먼저 선택하고 기본 후보를 채울 때도 같은 상품과 같은 분류(무드등, 양말, 키링 등)는 한 번만 쓴다. 그 목록은 이름·검색어에 피하고 싶은 선물이나 금지 품목(칼류, 라이터·폭죽, 다이어트·성인용품, 술·담배, 현금·상품권·쿠폰)이 들어간 상품과 가격 하한이 예산보다 높은 상품을 미리 뺀 것이다. 가격 상한은 예산으로 자른다. `reason`에 금지 품목이 나오면 그 후보를 버린다. 부분 문자열 검사라 모든 표현을 거르지는 못한다. 화면은 예비 후보를 ‘기본 후보’로 표시하고 개인화 문구를 쓰지 않는다.
- **시간** — `maxDuration`은 30초다. SDK 시도당 8초, 재시도 최대 2회이며 재시도 대기를 포함한 **전체 20초**가 지나면 요청을 끊고 예비 후보로 응답한다. 네트워크가 끊어지면 화면에서 재시도와 직접 입력을 제공한다.
- **호출량** — IP당 1분 20회를 넘으면 429다. 서버 전체에서 1시간에 AI 호출 300회를 넘으면 모델을 부르지 않고 예비 후보만 돌려준다. 두 제한 모두 서버 메모리 기준이라 Vercel 인스턴스마다 따로 센다. 운영용 공유 제한은 #22에서 다룬다.

## 2. 게임 API 공통 규약

- 같은 출처의 JSON 요청을 사용한다. 방 생성·신규 입장 시 방별 HttpOnly 쿠키를 발급한다. 이후 방 ID와 쿠키로 서버가 내 참여자 ID를 정한다. 클라이언트가 보낸 방장 여부, 발신자, 수신자, 실제 역할과 채점 결과를 신뢰하지 않는다.
- 아래 표의 `R`은 `/api/rooms/{roomId}`다. 경로의 roomId와 참여자 ID는 UUID다. 초대 링크는 `/join/{inviteCode}`다. 초대 코드만으로 참여자 API를 호출할 수 없다.
- **D1** — 초대 페이지 서버가 코드로 방을 찾고 그 방의 쿠키를 검증한다. 유효하면 [재방문 기준](GAME_RULES.md)대로 이동한다. 공개 초대 응답에는 복귀용 개인 정보를 넣지 않는다. 쿠키가 없거나 유효하지 않으면 닉네임으로 세션을 재발급하지 않는다.
- 표의 중괄호는 JSON 필드 목록이다. 본문이 없는 쓰기는 `{}`를 보낸다. 생성·신규 입장은 201, 나머지 성공은 200이다. 성공 데이터는 최상위 객체로 반환한다. 개인 응답은 `Cache-Control: private, no-store`로 보낸다.
- 문자열은 공백만 있으면 거절한다. 닉네임은 1~20자, 선물명은 1~100자, 이유는 1~500자로 제안한다. 프로필·문답은 1절의 길이 제한을 쓰되 게임에서는 세 항목 모두 필수다. 질문과 답변은 원문 길이를 검사하고 문장부호와 말투를 보존한다.

## 3. 초대와 진행

| 화면 | 요청 | 본문 | 성공 응답과 제약 |
| --- | --- | --- | --- |
| 02 | `POST /api/rooms` | `{nickname, budget}` | `{roomId, inviteCode, participantId}`. 예산은 1원 이상 안전 정수. 방장도 참여자로 생성 |
| 03 | `GET /api/invites/{inviteCode}` | 없음 | `{hostNickname, budget, participantCount}`. V2 시안에 한해 인원 포함. 명단·프로필 없음 |
| 03 | `POST /api/rooms/join` | `{inviteCode, nickname}` | `{roomId, participantId}`. 유효한 해당 방 쿠키가 있으면 단계와 관계없이 200으로 기존 ID 반환. 그 외에는 waiting에서만 201 신규 입장 |
| 04·13 | `GET R` | 없음 | 아래 방 응답. 방장도 동일한 공개 범위 적용 |
| 05 | `PUT R/profile` | `{likes, habits, avoid}` | `{profileComplete: true}`. waiting에서만 저장 |
| 04 | `POST R/draw` | `{}` | `{status: "playing"}`. 방장만 가능. 두 역할을 최소 한 명씩 보장. 배정표와 역할별 인원수는 반환하지 않음 |
| 05–09·12 | `GET R/me` | 없음 | 아래 개인 응답. 04에서 추첨 확인 시 06, 재방문 시 본인의 취향·추리 상태로 복귀 화면 결정 |
| 08 | `POST R/questions` | `{questions: [문장1, 문장2, 문장3]}` | `{sent: true}`. 내 배정에 한 번에 저장 |
| 09 | `POST R/answers` | `{answers: [답1, 답2, 답3]}` | `{answered: true}`. 나에게 온 질문 순서대로 저장 |
| 10 | `POST R/recommend` | `{}` | 진행 중 선물 등록 전까지 재호출 가능. 서버가 내 역할·방 예산·상대 취향·문답 세 쌍을 구성해 1절 함수를 호출. 응답은 1절과 동일 |
| 11 | `POST R/gifts` | `{name, reason, fromCandidate}` | `{giftRegistered: true}`. 직접 입력이면 fromCandidate는 false. 추천 이유 자동 저장 금지 |
| 12 | `POST R/guesses` | `{guessedSantaId, guessedRole}` | `{guessSubmitted: true}`. 내 선물 등록 후 같은 방의 다른 사람과 good 또는 anti를 선택 |
| 13 | `POST R/reveal` | `{}` | `{status: "revealed"}`. 방장만 가능. 개인 결과는 포함하지 않음 |

**방 응답**은 `{roomId, status, budget, me, counts, participants}`다. `me`는 `{id, isHost}`, `counts`는 `{participants, profiles, gifts, guesses}` 숫자 네 개다. 명단에는 `{id, nickname, profileComplete, giftRegistered}`만 담는다. 개인별 추리 여부는 본인의 개인 응답에서만 조회한다. 방장에게만 초대용 `inviteCode`를 추가한다.

**개인 응답**은 `{profile, outgoing, incoming, giftRegistered, guessSubmitted}`다. profile은 본인의 취향이며 미작성 시 null이다. 추첨 전 두 관계도 null이다. 추첨 후에는 다음 구조를 사용한다.

| 필드 | 내용 |
| --- | --- |
| `outgoing` | `{role, receiver: {nickname, profile}, questions, answers}`. 내가 보낸 질문과 상대의 답변은 각각 null 또는 문자열 세 개 |
| `incoming` | `{questions, answered}`. 질문은 null 또는 원문 세 개. 발신자·배정 ID, 역할, 프로필, 전송 시각을 포함하지 않음 |

**연동 시 유의점**

- **D2** — 상호 배정이어도 `GET R/me`는 두 방향을 분리한다. `incoming`에 상호 배정 여부나 상대 식별자를 추가하지 않는다.

- **D4** — 질문·답변·선물·추리는 확인창에서 확정할 때만 요청한다. 저장 후 수정·삭제 API는 제공하지 않는다. 진행 중 같은 행동을 다시 제출하면 409 `already_submitted`로 거절한다. 선물 등록 후 게임 추천 요청도 409 `already_submitted`로 거절한다. 응답이 끊겼다면 `GET R/me`의 `outgoing.questions`, `incoming.answered`, `giftRegistered`, `guessSubmitted`로 각각 저장 여부를 먼저 확인한다.
- **D5** — 연결이 끊겨도 `GET R`의 총인원과 기존 제출 수를 유지한다. `POST R/reveal`은 일반 참여자에게 403 `forbidden`, 전원 제출 전 방장에게 409 `reveal_pending`을 반환한다. 복귀 불가로 다시 시작할 때는 `POST /api/rooms`로 별도 방을 만든다.

- V2의 인원 표시는 [DESIGN 후속 체크리스트](DESIGN.md)에 남아 있는 PRD 공개 범위의 예외다. PRD 반영 시 03의 인원 행과 `participantCount`를 함께 제거한다.
- 답변 세 개가 도착한 뒤부터 선물을 등록하기 전까지 추천을 요청할 수 있다. 예산이 1절 범위를 벗어나면 11로 안내한다. 0~2개일 때는 남은 후보와 재시도·직접 입력을 제공한다. 후보를 눌러도 선물 건수를 늘리지 않는다. 쇼핑은 `searchUrl`을 새 창으로 연다.
- 방별 추천 경로는 신규 제안이다. 현재 독립 경로는 같은 출처 검사와 인스턴스별 메모리 호출량 제한만 있고 세션 검증은 없다. 운영에서는 독립 경로를 비활성화하고 세션 검증과 공유 호출량 제한을 적용한 뒤 유료 호출을 허용한다(#22). 시연 스크립트와 미리보기 화면(#33)은 독립 경로를 사용한다.

## 4. 결과 공개 · 14

두 요청 모두 방 공개 후에만 가능하다. 예시는 SOLO24의 민지다. 시연 데이터의 공개 직전 상태에서 방장이 공개했다고 가정한다. [개인별 결과 검증 절차](RESULTS.md)에서 첫 응답과 확인 후 응답을 비교한다.

`GET R/results`는 첫 확인 전 아래 필드만 보낸다. 실제 산타 정보와 채점값은 키 자체를 생략한다.

```json
{
  "stage": "gift",
  "gift": { "name": "대용량 디저트 접시" },
  "guess": { "nickname": "도윤", "role": "anti" }
}
```

`POST R/results/confirm`에 `{}`를 보내면 본인의 확인 시각을 기록한다. 이후 같은 요청을 반복하거나 다시 조회해도 다음 형태를 반환한다.

```json
{
  "stage": "answer",
  "gift": { "name": "대용량 디저트 접시", "reason": "케이크 혼자 다 먹는다며!! 한 판 통째로 올려도 되는 접시야!! 메리 솔크!!" },
  "guess": { "nickname": "도윤", "role": "anti" },
  "actualSanta": { "nickname": "하린", "role": "good" },
  "identityCorrect": false,
  "roleCorrect": false,
  "message": "완벽하게 속았네요!"
}
```

## 5. 오류와 복구

공통 형식은 `{"error":{"code":"nickname_taken","message":"이미 사용 중인 닉네임이에요."}}`이다. 1절 구현은 `bad_request`, `forbidden`, `rate_limited`, `internal`을 반환한다. 다음은 게임용 제안이다.

| HTTP | code | 클라이언트 처리 |
| --- | --- | --- |
| 400 | `bad_request`, `unsupported_budget` | 입력 유지·수정. 추천 범위 밖이면 직접 등록 |
| 401 / 403 | `session_required` / `forbidden` | 유효한 세션 필요 / 방장 전용 행동 차단 |
| 404 | `not_found` | 잘못된 초대 코드, 없는 방 또는 다른 방의 자원. 타인 정보 생략 |
| 409 | `nickname_taken`, `room_closed` | 닉네임 재입력 또는 신규 입장 종료 안내 |
| 409 | `too_few_players`, `profiles_pending`, `reveal_pending` | 방 현황을 갱신하고 미완료 조건 표시 |
| 409 | `wrong_phase`, `questions_pending`, `answers_pending`, `gift_required`, `already_submitted` | 방과 내 상태를 다시 읽고 가능한 행동 표시 |
| 429 / 500 | `rate_limited` / `internal` | 잠시 후 재시도. 추천 실패 시 직접 등록 가능 |

저장 응답을 받지 못했다면 입력을 유지하고 방과 본인 상태를 먼저 재조회한다. 이미 완료된 작업은 다시 제출하지 않는다. 추첨·공개 요청이 겹치면 뒤 요청은 변경된 단계에 따라 409를 받는다.
