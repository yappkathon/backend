import { InputError, parseRecommendInput, recommendGifts } from "@/lib/recommend";

// 이 요청의 최대 실행 시간(초). AI 호출 자체는 15초에서 끊고 예비 추천으로 넘어간다.
export const maxDuration = 30;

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
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "bad_request", message: "JSON 형식의 요청 본문이 필요해요." } }, { status: 400 });
  }

  try {
    const input = parseRecommendInput(body);
    const result = await recommendGifts(input);
    return Response.json(result);
  } catch (err) {
    if (err instanceof InputError) {
      return Response.json({ error: { code: "bad_request", message: err.message } }, { status: 400 });
    }
    console.error("[recommend] 예상하지 못한 오류:", err);
    return Response.json({ error: { code: "internal", message: "추천을 만들지 못했어요. 다시 시도해 주세요." } }, { status: 500 });
  }
}
