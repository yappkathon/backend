# 01–14 공통 UI 사용법

[PRD](PRD.md) 화면 번호에 맞춰 [DESIGN](DESIGN.md)의 V1 두 스타일을 사용한다. 루트 레이아웃의 `.screen`이 너비를 390px까지 제한한다. 그 안에 [Flow](../src/components/ui.tsx)를 놓고 본문에는 `className="content"`, 하단에는 `Actions`를 쓴다.

| 화면 | Flow와 Bar의 variant | 주요 버튼 | Card | 입력면 |
| --- | --- | --- | --- | --- |
| 01–05 | `invite` (기본) | 56px · #921127 | #232323 | #232323 |
| 06–14 | `activity` | 48px · #9B1B30 | #2A2A2C | #2C2C2E |

Figma [02](https://www.figma.com/design/udY20wMI6uQPhVRNcP1ooR/?node-id=4-119), [03](https://www.figma.com/design/udY20wMI6uQPhVRNcP1ooR/?node-id=4-175), [12](https://www.figma.com/design/udY20wMI6uQPhVRNcP1ooR/?node-id=4-2436), [13](https://www.figma.com/design/udY20wMI6uQPhVRNcP1ooR/?node-id=4-2501)의 공통 요소를 기준으로 삼았다. 새 [09 시안](https://www.figma.com/design/udY20wMI6uQPhVRNcP1ooR/?node-id=58-295)은 버튼이 56px이다. 이번 구현에서는 06–14를 48px로 유지하며 통일 기준과 V2–V4는 팀 검토에 남긴다.

## B · 08–11 입력과 하단 버튼

`Flow`에 `onSubmit`을 전달하면 form으로 렌더링한다. `Button`은 기본적으로 일반 버튼이다. 폼을 제출할 때만 `type="submit"`을 지정한다. `ActionRow`의 버튼 두 개는 390px에서 171px씩 나란히 놓이고 320px에서는 세로로 쌓인다.

```tsx
<Flow variant="activity" onSubmit={validate}>
  <Bar variant="activity" title="받은 질문" back={activityUrl} />
  <div className="content">
    <Card>{question}</Card>
    <Field multiline name="answer1" label="첫 번째 답변"
      value={answer} onChange={event => setAnswer(event.target.value)} error={error} />
  </div>
  <Actions>
    <Button type="submit" disabled={!ready} loading={pending}>답변 3개 보내기</Button>
    <ActionLink variant="plain" href={activityUrl}>내 활동으로</ActionLink>
  </Actions>
</Flow>
```

`Field`는 필수 입력이 기본이며 `hint`보다 `error`를 우선해 표시한다. `multiline`이면 64px부터 시작하는 textarea가 된다. 08·09는 세 항목을 모두 검사하고 공백만 있는 문장은 거절한다. 폼을 열 때 질문 원문과 입력값을 구분한다.

## B·C · 08·09·11·12 제출 확인

검증을 통과한 경우에만 [ConfirmDialog](../src/components/confirm-dialog.tsx)를 폼 안에 추가한다. 폼은 유지하고 취소하거나 Esc를 누르면 확인창만 제거한다. 확인 문구와 확정 버튼은 `screen`에 따라 달라진다.

```tsx
{confirming && (
  <ConfirmDialog screen="12" onCancel={() => setConfirming(false)} onConfirm={saveGuess} />
)}
```

- `onConfirm`은 저장 요청이 끝날 때까지 기다린다. 그동안 두 버튼과 Esc를 차단한다. 성공하면 호출한 화면에서 확인창을 닫고 제출을 막거나 다음 화면으로 이동한다.
- 응답이 끊기면 [API의 D4 복구 절차](API.md)에 따라 호출한 화면에서 먼저 본인 상태를 조회한다. **저장되지 않았음을 확인했을 때만** 재시도 안내 문자열을 반환한다.
- 재조회까지 실패하면 예외를 던진다. 확인창은 새로고침만 제공한다. 새로고침 후에는 본인 상태부터 확인하고, 이미 저장한 경우에는 입력 화면을 열지 않는다.

## 로컬 회귀 테스트

Chrome과 pnpm으로 실행한다. [예제](../tests/common-ui-example.tsx)는 API 호출 없이 지연·실패·성공·상태 미확인을 모의한다. 테스트용 경로는 평소 빌드에 포함하지 않는다.

첫 번째 터미널에서 임시 경로를 만들고 개발 서버를 실행한다.

```sh
mkdir src/app/ui-example && cp tests/common-ui-example.tsx src/app/ui-example/page.tsx
pnpm dev --hostname 127.0.0.1 --port 3002
```

다른 터미널에서 [브라우저 테스트](../tests/common-ui.mjs)를 실행한다.

```sh
qa=$(mktemp -d)
npm install --prefix "$qa" --ignore-scripts playwright-core@1.66.1
cp tests/common-ui.mjs "$qa/"
node "$qa/common-ui.mjs"
```

테스트 후 서버를 종료하고 임시 경로를 정리한다.

```sh
cmp tests/common-ui-example.tsx src/app/ui-example/page.tsx && rm src/app/ui-example/page.tsx && rmdir src/app/ui-example
```

- 320px·390px에서 01–05 방 만들기, 0원 거절, 긴 한글, 초대 링크 복사, 취향 저장, 중복 닉네임 수정과 입장을 확인한다.
- 08·09·11·12는 확인창 포커스, 취소 시 입력 보존, 저장 중 더블클릭·Esc 차단, 실패 후 재시도와 성공 후 비활성화를 확인한다.
- 키보드 영역은 뷰포트 높이를 320px로 줄여 모의한다. 실기기 키보드와 서버의 중복 요청 거절은 별도 검증 대상이다.
