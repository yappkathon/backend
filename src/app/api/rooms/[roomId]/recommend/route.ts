import { BUDGET_MAX, BUDGET_MIN, parseRecommendInput, recommendGifts } from "@/lib/recommend";
import { api, body, fail, roomRpc } from "@/lib/server/game";

export const maxDuration = 30;

// #22 운영용 공유 한도. DB에 기록하므로 서버 인스턴스가 여러 개여도 같이 센다.
const GIVER_HOURLY = 10;
const TOTAL_HOURLY = 300;

// PRD 10. 본인 배정·역할·방 예산·상대 취향·문답 세 쌍을 서버에서 조합한다.
// 답변 미완료, 범위 밖 예산, 선물 등록 후, 다른 방 세션은 DB 함수가 모델 호출 전에 거절한다.
export function POST(request: Request, context: RouteContext<"/api/rooms/[roomId]/recommend">) {
  return api(request, async () => {
    const { roomId } = await context.params;
    if (Object.keys(await body(request)).length) fail("bad_request");
    const raw = await roomRpc(roomId, "game_recommend_input", {
      p_budget_min: BUDGET_MIN,
      p_budget_max: BUDGET_MAX,
      p_giver_hourly: GIVER_HOURLY,
      p_total_hourly: TOTAL_HOURLY,
    });
    let input;
    try {
      input = parseRecommendInput(raw);
    } catch {
      fail("internal");
    }
    return Response.json(await recommendGifts(input));
  });
}
