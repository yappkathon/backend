import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { GameError, isRoomId } from "@/lib/game";

const errors = {
  gift_required: [409, "선물을 먼저 등록해 주세요."],
  bad_request: [400, "입력한 내용을 확인해 주세요."],
  session_required: [401, "참여 정보가 없어요. 초대 링크로 다시 입장해 주세요."],
  forbidden: [403, "이 작업을 할 권한이 없어요."],
  not_found: [404, "방을 찾을 수 없어요. 초대 링크를 확인해 주세요."],
  nickname_taken: [409, "이미 쓰는 이름이에요. 다른 닉네임을 입력해 주세요."],
  room_closed: [409, "이미 추첨이 끝나 입장할 수 없어요."],
  too_few_players: [409, "방장을 포함해 3명 이상 모여야 해요."],
  reveal_pending: [409, "모두 선물을 등록하고 추리를 제출해야 공개할 수 있어요."],
  profiles_pending: [409, "아직 취향 카드를 쓰고 있는 친구가 있어요."],
  wrong_phase: [409, "방의 진행 단계가 바뀌었어요. 현재 상태를 확인해 주세요."],
  already_submitted: [409, "이미 제출했어요. 저장된 내용을 다시 불러올게요."],
  questions_pending: [409, "아직 받은 질문이 없어요. 질문이 오면 답할 수 있어요."],
  answers_pending: [409, "답변 세 개가 도착하면 추천받을 수 있어요."],
  unsupported_budget: [400, "이 예산은 AI 추천 범위 밖이에요. 선물을 직접 입력해 주세요."],
  rate_limited: [429, "추천을 너무 자주 요청했어요. 잠시 후 다시 시도해 주세요."],
  internal: [500, "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요."],
} as const;

function errorCode(code: string) {
  return Object.hasOwn(errors, code) ? code as keyof typeof errors : "internal";
}

export function fail(code: string): never {
  const key = errorCode(code);
  throw new GameError(key, errors[key][1]);
}

// Local and PR previews work without credentials. Never silently run mock games in production.
export function databaseEnabled() {
  if (process.env.VERCEL_ENV === "preview") return false;
  if (process.env.VERCEL_ENV === "production") return process.env.DATA_SOURCE !== "mock";
  return process.env.DATA_SOURCE === "supabase";
}

export async function api(request: Request, handler: () => Promise<Response>): Promise<Response> {
  await connection();
  let response: Response;
  try {
    if (!databaseEnabled()) fail("not_found");
    if (request.method !== "GET" && request.method !== "HEAD") {
      const origin = request.headers.get("origin");
      const url = new URL(request.url);
      const host = request.headers.get("host") ?? url.host;
      if (origin !== url.protocol + "//" + host) fail("forbidden");
    }
    response = await handler();
  } catch (error) {
    const code = error instanceof GameError ? errorCode(error.code) : "internal";
    const [status, message] = errors[code];
    response = Response.json({ error: { code, message } }, { status });
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function body(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") fail("bad_request");
  const value = await request.json().catch(() => null);
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("bad_request");
  return value;
}

function sessionHash(token: string) {
  // PostgREST bytea hex input. Only the random token stays in the HttpOnly cookie.
  return "\\x" + createHash("sha256").update(token).digest("hex");
}

export function newSession() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: sessionHash(token) };
}

function cookieName(roomId: string) {
  return "anti-santa-" + roomId.toLowerCase();
}

export async function setSession(roomId: string, token: string) {
  (await cookies()).set(cookieName(roomId), token, {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production",
  });
}

export async function readSession(roomId: string) {
  if (!isRoomId(roomId)) fail("not_found");
  const token = (await cookies()).get(cookieName(roomId))?.value;
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? sessionHash(token) : null;
}

export async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!databaseEnabled() || !url || !key) fail("internal");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  const { data, error } = await client.rpc(name, args);
  if (error) fail(error.code === "P0001" ? error.message : "internal");
  return data as T;
}

export async function roomRpc<T>(roomId: string, name: string, args: Record<string, unknown> = {}) {
  const hash = await readSession(roomId);
  if (!hash) fail("session_required");
  return rpc<T>(name, { ...args, p_room_id: roomId, p_session_hash: hash });
}
