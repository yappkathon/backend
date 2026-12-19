<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## 안티산타 작업 기준

- 기능 이슈·PR·테스트에는 [PRD](docs/PRD.md)의 해당 화면 번호를 적고 관련된 [DESIGN](docs/DESIGN.md) V1–V4 항목을 확인한다. 미결정 사항은 팀의 검토 상태를 유지한다.
- 새로 추가하거나 교체하는 래스터 이미지는 Figma에서 **4배수(4x)**로 내보내고 화면에는 시안의 **1배 크기**로 표시한다. 벡터는 SVG로 유지한다. [이미지 추출 및 적용 기준](docs/DESIGN.md#이미지-추출-및-적용)을 따른다.
- 구현 전에 [기술 명세](docs/ARCHITECTURE.md)와 해당 [규칙](docs/GAME_RULES.md)·[DB](docs/DATABASE.md)·[API](docs/API.md)를 확인한다. 계약을 바꾸면 같은 PR에 문서와 검증 결과를 포함한다.
- 세션으로 참여자를 식별한다. 익명 질문의 발신자와 개인 확인 전 정답이 응답에 포함되지 않는지 검사한다. 시연용 방 전체를 클라이언트에 전달하지 않는다.
- 코드 변경은 pnpm으로 검증한다. `pnpm lint`, `pnpm build`와 해당 화면의 PRD 인수 시나리오를 확인한다. 문서 변경은 링크·예시·구현 일치 여부와 `git diff --check`를 확인한다.
- AI 사전 리뷰 후 GitHub CLI로 PR을 만들고 팀원에게 리뷰를 요청한다. 검증하지 못한 항목과 제품 결정이 필요한 항목을 PR에 남긴다.
