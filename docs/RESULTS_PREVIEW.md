# PRD 14 · 선물 상자 모션 미리보기

`pnpm dev --port 3042`로 실행하고 [선물 공개 미리보기](http://localhost:3042/preview/results)를 연다. [14번 시안](https://www.figma.com/design/udY20wMI6uQPhVRNcP1ooR/?node-id=4-2577)의 예시 선물명과 내 예상만 표시한다. 실제 방을 사용하지 않으며 ‘산타 확인’은 비활성화한다.

1. 390 × 844와 320 × 568에서 상자와 하단 버튼이 보이고 가로 스크롤이 없는지 확인한다. [첨부 모션](../public/lottie/gift-to-clock.json)의 첫 장면에서 입력을 기다린다.
2. 상자를 누르면 상자가 흔들리고 뚜껑이 열리며 시계가 나온다. 연속 입력해도 처음부터 다시 시작하지 않는다. 2.5초 뒤 시계에서 멈추면 Enter 또는 Space로 다시 재생한다.
3. 기기의 동작 줄이기를 켜고 새로고침한다. 상자를 열면 즉시 시계가 보인다. 재생 중에 설정을 켜도 시계에서 멈춘다.
4. 개발자 도구에서 `/lottie/gift-to-clock.json`을 차단한 뒤 새로고침한다. [시안의 정적 상자](../public/activity/gift.svg)와 선물 안내가 남아야 한다.
5. 초기 HTML과 네트워크 요청에서 실제 산타·역할·이유·채점값이 없고 상자를 열어도 확인 요청을 보내지 않는지 검사한다.

[개인별 결과 공개 #26](https://github.com/yappkathon/backend/issues/26)에서 [GiftBox](../src/components/gift-box.tsx)를 선물 단계에 배치한다. [산타 확인과 채점](API.md)은 상자 재생과 독립적인 동작이다. 확인 후 배치는 [V4](DESIGN.md)의 검토 대상으로 유지한다.

## Chrome 회귀 테스트

서버를 실행한 상태에서 다른 터미널로 [브라우저 테스트](../tests/gift-box.mjs)를 실행한다.

```sh
qa=$(mktemp -d)
npm install --prefix "$qa" --ignore-scripts playwright-core@1.66.1
cp tests/gift-box.mjs "$qa/"
node "$qa/gift-box.mjs"
```
