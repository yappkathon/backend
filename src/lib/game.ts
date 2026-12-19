// The room roster and a member's private response have different audiences.
export type Profile = { likes: string; habits: string; avoid: string };

export type RoomState = {
  roomId: string;
  status: "waiting" | "playing" | "ready_to_reveal" | "revealed";
  budget: number;
  inviteCode?: string;
  me: { id: string; isHost: boolean };
  counts: { participants: number; profiles: number; gifts: number; guesses: number };
  participants: { id: string; nickname: string; profileComplete: boolean; giftRegistered: boolean }[];
};

export type MeState = {
  profile: Profile | null;
  outgoing: {
    role: "good" | "anti";
    receiver: { nickname: string; profile: Profile };
    questions: string[] | null;
    answers: string[] | null;
  } | null;
  incoming: { questions: string[] | null; answered: boolean } | null;
  giftRegistered: boolean;
  guessSubmitted: boolean;
};

export function isRoomId(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export class GameError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export async function gameRequest<T>(
  path: string, method: "GET" | "POST" | "PUT" = "GET", data?: unknown, signal?: AbortSignal,
): Promise<T> {
  try {
    const response = await fetch(path, {
      method, signal, cache: "no-store",
      ...(method === "GET" ? {} : {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data ?? {}),
      }),
    });
    const result = await response.json();
    if (response.ok) return result;
    if (result?.error?.code) throw new GameError(result.error.code, result.error.message);
  } catch (error) {
    if (error instanceof GameError || signal?.aborted) throw error;
  }
  throw new GameError("network", "연결이 끊겼어요. 네트워크를 확인해 주세요.");
}
