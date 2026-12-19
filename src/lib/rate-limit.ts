/**
 * 메모리에 세는 단순한 호출 제한 (고정 시간 창).
 *
 * 서버 인스턴스마다 따로 세기 때문에 정확한 전체 한도는 아니다. 누군가 주소를 알아내
 * AI를 반복 호출해 사용량을 바닥내는 것을 늦추는 용도다.
 * 방 참여자 로그인(Supabase)이 생기면 "이 방의 참여자인지" 확인을 더하는 게 정식 해결책이다.
 */
type Bucket = { count: number; resetAt: number };

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

export function createRateLimiter(limit: number, windowMs: number) {
  const buckets = new Map<string, Bucket>();

  return function check(key: string, now = Date.now()): RateLimitResult {
    // 끝난 시간 창은 가끔 치워서 메모리가 계속 늘지 않게 한다
    if (buckets.size > 5_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }

    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return { ok: true };
    }
    if (bucket.count >= limit) {
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
    }
    bucket.count += 1;
    return { ok: true };
  };
}

/** 요청한 사람의 IP. Vercel은 x-forwarded-for 맨 앞에 실제 IP를 넣는다. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}
