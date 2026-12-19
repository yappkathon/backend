// PRD 12 only. Each fixture represents one participant's view before submission.
export function guessPreview(code: string) {
  if (code !== "GUESS4" && code !== "GUESS3" && code !== "NOGIFT") return null;

  const names = code === "GUESS3" ? ["수현", "민지", "지호"] : ["수현", "민지", "지호", "하은"];
  const participants = names.map((nickname, index) => ({ id: code + "-" + index, nickname }));
  const me = participants[0];
  return {
    code,
    key: "preview:guess:" + me.id,
    giftRegistered: code !== "NOGIFT",
    friends: participants.filter(friend => friend.id !== me.id),
    questions: code === "GUESS3" ? null : [
      "주말엔 보통 뭐 해?? ㅎㅎ",
      "매일 꼭 하는 습관 같은 거 있어?",
      "요즘 제일 필요한 거 하나만 말해 줘!",
    ],
  };
}

export type GuessPreview = NonNullable<ReturnType<typeof guessPreview>>;

export function saveGuess(
  storage: Pick<Storage, "getItem" | "setItem">,
  preview: GuessPreview,
  { guessedSantaId, guessedRole }: { guessedSantaId: string; guessedRole: string },
) {
  if (!preview.giftRegistered) return "gift_required";
  if (storage.getItem(preview.key) !== null) return "already_submitted";
  if (!preview.friends.some(friend => friend.id === guessedSantaId) ||
      (guessedRole !== "good" && guessedRole !== "anti")) return "bad_request";

  storage.setItem(preview.key, JSON.stringify({ guessedSantaId, guessedRole }));
  return "saved";
}
