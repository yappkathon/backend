type Santa = { nickname: string; role: "good" | "anti" };

export type Gift = {
  stage: "gift";
  gift: { name: string };
  guess: Santa;
};

export type Answer = {
  stage: "answer";
  gift: { name: string; reason: string };
  guess: Santa;
  actualSanta: Santa;
  identityCorrect: boolean;
  roleCorrect: boolean;
  message: string;
};
