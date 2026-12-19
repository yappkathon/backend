import "server-only";
import { fail } from "@/lib/server/game";

// PRD 08–11 입력 검증. 말투와 문장부호는 그대로 두고 앞뒤 공백만 뺀다.
export function text(value: unknown, max: number) {
  if (typeof value !== "string") fail("bad_request");
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max || trimmed.includes("\0") || !trimmed.isWellFormed()) fail("bad_request");
  return trimmed;
}

export function triple(value: unknown, max: number) {
  if (!Array.isArray(value) || value.length !== 3) fail("bad_request");
  return value.map((item) => text(item, max));
}

export async function only<K extends string>(input: Promise<Record<string, unknown>>, keys: K[]) {
  const value = await input;
  if (Object.keys(value).length !== keys.length || keys.some((key) => !Object.hasOwn(value, key))) fail("bad_request");
  return value as Record<K, unknown>;
}
