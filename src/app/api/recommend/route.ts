import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { InputError, parseRecommendInput, recommendGifts } from "@/lib/recommend";
import { databaseEnabled } from "@/lib/server/game";

// 이 요청의 최대 실행 시간(초). AI 호출 전체는 20초에서 끊고 예비 추천으로 넘어간다.
export const maxDuration = 30;

// 같은 와이파이를 쓰는 시연장에서도 걸리지 않을 만큼 넉넉하게: 한 IP당 1분에 20번
const perIpLimit = createRateLimiter(20, 60_000);
// Gemini 사용량 보호: 서버 한 대당 1시간에 300번까지만 AI를 부르고, 넘으면 예비 추천만 준다
const aiQuota = createRateLimiter(300, 60 * 60_000);

function error(status: number, code: string, message: string, headers?: HeadersInit) {
  return Response.json({ error: { code, message } }, { status, headers });
}

/** 브라우저가 보낸 Origin 이 이 서비스와 같은 주소인지. Origin 이 없으면(서버·스크립트 호출) 통과시킨다. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false; // "null" 같은 값
  }
}

/**
 * POST /api/recommend
 *
 * 요청 예:
 * {
 *   "role": "anti",               // "good"(착한 산타) | "anti"(안티산타)
 *   "budget": 30000,              // 원
 *   "profile": { "likes": "커피", "habits": "늦잠", "avoid": "향이 강한 제품" },
 *   "answers": [{ "question": "주말엔 보통 뭐 해?", "answer": "침대에서 뒹굴어." }]
 * }
 *
 * 응답 200: { source: "ai" | "fallback" | "mixed", keywords: string[], candidates: GiftCandidate[] }
 * 응답 400: { error: { code: "bad_request", message } }
 * 응답 403: { error: { code: "forbidden", message } }      다른 사이트의 페이지에서 부른 경우
 * 응답 429: { error: { code: "rate_limited", message } }   너무 자주 부른 경우 (Retry-After 헤더 포함)
 */
export async function POST(request: Request) {
  // #22 운영에서는 방 세션을 거치는 /api/rooms/{roomId}/recommend만 쓴다. 이 경로는 미리보기와 시연 스크립트용이다.
  if (process.env.VERCEL_ENV === "production" && databaseEnabled()) {
    return error(404, "not_found", "방 화면에서 추천을 받아 주세요.");
  }

  if (!isSameOrigin(request)) {
    return error(403, "forbidden", "이 서비스 화면에서만 추천을 받을 수 있어요.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error(400, "bad_request", "JSON 형식의 요청 본문이 필요해요.");
  }

  try {
    const input = parseRecommendInput(body);

    const limited = perIpLimit(clientIp(request));
    if (!limited.ok) {
      return error(429, "rate_limited", `추천을 너무 자주 요청했어요. ${limited.retryAfterSec}초 뒤에 다시 시도해 주세요.`, {
        "Retry-After": String(limited.retryAfterSec),
      });
    }

    const skipAi = !aiQuota("all").ok;
    if (skipAi) console.warn("[recommend] 시간당 AI 호출 한도를 넘어 예비 추천만 돌려줘요.");

    const result = await recommendGifts(input, { skipAi });
    return Response.json(result);
  } catch (err) {
    if (err instanceof InputError) {
      return error(400, "bad_request", err.message);
    }
    console.error("[recommend] 예상하지 못한 오류:", err);
    return error(500, "internal", "추천을 만들지 못했어요. 다시 시도해 주세요.");
  }
}
