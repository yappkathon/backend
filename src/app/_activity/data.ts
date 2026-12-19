// B 트랙(07–11) 화면이 쓰는 데이터와 요청. 화면은 이 파일을 거쳐서만 데이터를 읽고 쓴다.
// 방·배정 API(A 트랙 #15·#17)가 나오기 전까지는 sessionStorage 미리보기 데이터로 동작한다.
//
// 서버 연결 시 바꿀 함수 (API 명세 3절, R = /api/rooms/{roomId})
// - 읽기: readOutgoing · readIncoming · readGift · readGuessSubmitted → GET R/me 한 번으로 통합
//   지금은 동기 함수라 화면이 useState 초기값으로 바로 읽는다. 비동기로 바꾸면 각 화면에 로딩 상태가 필요하다.
// - 쓰기: sendQuestions → POST R/questions, sendAnswers → POST R/answers,
//   registerGift → POST R/gifts, requestRecommendations → POST R/recommend {}
//   지금 화면은 던진 Error의 message를 확인창의 재시도 문구로 보여 준다. 연결 후 409 already_submitted나
//   응답 끊김은 재시도 대신 GET R/me로 저장 여부를 먼저 확인한다 (API 명세 D4, docs/COMMON_UI.md).
// - 삭제: resetPreview · previewAnswerArrival (미리보기 전용), DEMO_* 데이터, 07의 '답변 도착시키기' 버튼
// - 유지: saveGiftDraft · readGiftDraft (10 → 11로 선물명만 넘기는 화면 내부 값)
import type { GiftCandidate, RecommendResult, SantaRole } from "@/lib/recommend";

export type { GiftCandidate, RecommendResult, SantaRole };

export type Profile = { likes: string; habits: string; avoid: string };

/** API 명세 3절의 개인 응답 `outgoing` (내가 산타인 방향) */
export type Outgoing = {
  role: SantaRole;
  receiver: { nickname: string; profile: Profile };
  questions: string[] | null;
  answers: string[] | null;
};

/** API 명세 3절의 개인 응답 `incoming` (내 산타 → 나). 발신자·역할 정보는 없다 (D2). */
export type Incoming = { questions: string[] | null; answered: boolean };

export type Gift = { name: string; reason: string; fromCandidate: boolean };

export const ROLE_LABEL: Record<SantaRole, string> = { good: "착한 산타", anti: "안티산타" };

/** PRD 4절 08의 기본 질문. 보낸 사람이 고친 원문 그대로 전달한다. */
export const DEFAULT_QUESTIONS = ["주말엔 보통 뭐 해?", "매일 반복하는 습관이 있어?", "요즘 가장 필요한 건 뭐야?"];
/** API 명세 1절의 길이 제한 */
export const TEXT_LIMIT = { question: 200, answer: 300 };

// src/lib/recommend.ts 의 BUDGET_MIN / BUDGET_MAX 와 같은 값.
// 그 파일은 서버 전용(Gemini 키)이라 화면 코드에서 값을 import 하지 않는다.
export const RECOMMEND_BUDGET = { min: 5_000, max: 1_000_000 };

export const paths = (code: string) => ({
  activity: `/rooms/${code}/activity`, // 07
  questions: `/rooms/${code}/questions`, // 08 (#20)
  answers: `/rooms/${code}/answers`, // 09 (#20)
  recommend: `/rooms/${code}/recommend`, // 10
  gift: `/rooms/${code}/gift`, // 11
  guess: `/rooms/${code}/guess`, // 12 (C 트랙)
  waiting: `/rooms/${code}/waiting`, // 13 (C 트랙)
});

// ---------------------------------------------------------------------------
// 미리보기 데이터: demo/demo-room.json 의 민지 → 수현 문답
// ---------------------------------------------------------------------------

const DEMO_OUTGOING: Outgoing = {
  role: "good",
  receiver: {
    nickname: "수현",
    profile: { likes: "커피, 재즈", habits: "늦잠, 알람 열 개", avoid: "향이 강한 제품" },
  },
  questions: ["주말엔 보통 뭐 해요? ㅎㅎ", "매일 반복하는 습관 있어요? ㅎㅎ", "요즘 제일 필요한 게 뭐예요? ㅎㅎ"],
  answers: [
    "침대에서 뒹굴어. 진짜 한 발짝도 안 나가.",
    "알람 열 개 맞추고 마지막 거에 겨우 일어나.",
    "아침에 딱 한 시간만 더 자는 거.",
  ],
};

// 하린 → 민지 (내 산타가 나에게 보낸 질문)
const DEMO_INCOMING: Incoming = {
  questions: ["주말엔 보통 뭐 해!!", "혼자 살면서 생긴 이상한 습관 있어?!", "크리스마스에 제일 자주 하는 말은?!"],
  answered: false,
};

const outgoingKey = (code: string) => "preview:outgoing:" + code;
const incomingKey = (code: string) => "preview:incoming:" + code;
const guessKey = (code: string) => "preview:guess:" + code;
const giftKey = (code: string) => "preview:gift:" + code;

/**
 * 내가 산타인 방향의 배정과 문답. 미리보기에서는 다른 화면이 저장한 값이 있으면 쓰고,
 * 없으면 시연 데이터를 쓴다. `?role=anti` 로 역할을 바꿔 볼 수 있다 (미리보기 전용).
 */
export function readOutgoing(code: string, roleOverride?: string | null): Outgoing {
  const saved = sessionStorage.getItem(outgoingKey(code));
  let outgoing: Outgoing = saved ? JSON.parse(saved) : DEMO_OUTGOING;
  if ((roleOverride === "good" || roleOverride === "anti") && roleOverride !== outgoing.role) {
    outgoing = { ...outgoing, role: roleOverride };
    sessionStorage.setItem(outgoingKey(code), JSON.stringify(outgoing));
  }
  return outgoing;
}

export function readIncoming(code: string): Incoming {
  const saved = sessionStorage.getItem(incomingKey(code));
  return saved ? JSON.parse(saved) : DEMO_INCOMING;
}

/** 12 추리 제출 여부 (C 트랙이 같은 키에 저장하거나, 연결 후 `GET R/me`의 guessSubmitted) */
export function readGuessSubmitted(code: string): boolean {
  return sessionStorage.getItem(guessKey(code)) !== null;
}

export function readGift(code: string): Gift | null {
  const saved = sessionStorage.getItem(giftKey(code));
  return saved ? JSON.parse(saved) : null;
}

/** 08 질문 보내기. 연결 후: POST /api/rooms/{roomId}/questions {questions} */
export async function sendQuestions(code: string, questions: string[]): Promise<void> {
  const outgoing = readOutgoing(code);
  if (outgoing.questions) throw new Error("이미 질문을 보냈어요.");
  sessionStorage.setItem(outgoingKey(code), JSON.stringify({ ...outgoing, questions }));
}

/** 09 답변 보내기. 연결 후: POST /api/rooms/{roomId}/answers {answers} */
export async function sendAnswers(code: string, answers: string[]): Promise<void> {
  const incoming = readIncoming(code);
  if (!incoming.questions) throw new Error("아직 받은 질문이 없어요.");
  if (incoming.answered) throw new Error("이미 답변을 보냈어요.");
  if (answers.length !== incoming.questions.length) throw new Error("답변 세 개를 모두 적어 주세요.");
  sessionStorage.setItem(incomingKey(code), JSON.stringify({ ...incoming, answered: true }));
}

// --- 미리보기 전용 (서버 연결 시 삭제) -------------------------------------------

/** 07 주소에 ?preview=fresh: 질문을 보내기 전 상태로 되돌린다. */
export function resetPreview(code: string) {
  const outgoing = readOutgoing(code);
  sessionStorage.setItem(outgoingKey(code), JSON.stringify({ ...outgoing, questions: null, answers: null }));
  for (const key of [incomingKey(code), giftKey(code), draftKey(code), guessKey(code)]) sessionStorage.removeItem(key);
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(`preview:recommend:${code}:`)) sessionStorage.removeItem(key);
  }
}

/** 상대가 답한 것처럼 시연 답변을 채운다. 한 기기로 07 → 10을 시연할 때만 쓴다. */
export function previewAnswerArrival(code: string) {
  const outgoing = readOutgoing(code);
  if (!outgoing.questions || outgoing.answers) return;
  sessionStorage.setItem(outgoingKey(code), JSON.stringify({ ...outgoing, answers: DEMO_OUTGOING.answers }));
}

/** 10에서 고른 후보를 11의 선물 이름 칸에 채우기 위한 임시 값. 선물 등록 수와는 무관하다. */
type GiftDraft = { name: string };
const draftKey = (code: string) => "preview:gift-draft:" + code;

export function saveGiftDraft(code: string, draft: GiftDraft | null) {
  if (draft) sessionStorage.setItem(draftKey(code), JSON.stringify(draft));
  else sessionStorage.removeItem(draftKey(code));
}

export function readGiftDraft(code: string): GiftDraft | null {
  const saved = sessionStorage.getItem(draftKey(code));
  return saved ? JSON.parse(saved) : null;
}

/** 11 선물 등록. 연결 후: POST /api/rooms/{roomId}/gifts {name, reason, fromCandidate} */
export async function registerGift(code: string, gift: Gift): Promise<void> {
  if (readGift(code)) throw new Error("이미 선물을 등록했어요.");
  sessionStorage.setItem(giftKey(code), JSON.stringify(gift));
}

// ---------------------------------------------------------------------------
// 10 AI 추천
// ---------------------------------------------------------------------------

/**
 * 추천 요청. 지금은 독립 추천 API를 직접 부른다.
 * 연결 후: POST /api/rooms/{roomId}/recommend {} (서버가 역할·예산·취향·문답을 조합)
 */
export async function requestRecommendations(outgoing: Outgoing, budget: number, signal?: AbortSignal): Promise<RecommendResult> {
  const answers = (outgoing.answers ?? []).map((answer, i) => ({ question: outgoing.questions?.[i] ?? "", answer }));
  let res: Response;
  try {
    res = await fetch("/api/recommend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: outgoing.role, budget, profile: outgoing.receiver.profile, answers }),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error("인터넷 연결을 확인하고 다시 시도해 주세요.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error?.message ?? "추천을 받지 못했어요. 잠시 후 다시 시도해 주세요.");
  return body as RecommendResult;
}
