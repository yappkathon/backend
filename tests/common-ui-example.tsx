"use client";

import { useState } from "react";
import { ActionLink, Actions, Bar, Button, Card, Field, Flow } from "@/components/ui";
import { ConfirmDialog } from "@/components/confirm-dialog";

// PRD 08·09·11·12 D4 interaction fixture. No network requests or game data.
export default function Example() {
  const [screen, setScreen] = useState<"08" | "09" | "11" | "12">("08");
  const [open, setOpen] = useState(false);
  const [calls, setCalls] = useState(0);
  const [answer, setAnswer] = useState("");
  const [saved, setSaved] = useState(false);

  async function save() {
    setCalls(count => count + 1);
    await new Promise(resolve => setTimeout(resolve, 600));
    if (answer === "미확인") throw new Error();
    if (calls === 0) return "저장하지 못했어요. 다시 시도해 주세요.";
    setSaved(true);
    setOpen(false);
  }

  return (
    <Flow variant="activity" onSubmit={event => {
      event.preventDefault();
      if (!saved && answer.trim()) setOpen(true);
    }}>
      <Bar variant="activity" title="확인창 테스트" back="/" />
      <div className="content">
        <Card>{"공백없는긴한글".repeat(12)}</Card>
        <div>
          {(["08", "09", "11", "12"] as const).map(value => (
            <button type="button" key={value} className="p-3" onClick={() => setScreen(value)}>{value}</button>
          ))}
        </div>
        <Field multiline label="내용" name="answer" value={answer} disabled={saved}
          onChange={event => setAnswer(event.target.value)} />
        <output>요청 {calls}회</output>
      </div>
      <Actions>
        <Button type="submit" disabled={saved || !answer.trim()}>확인</Button>
        <ActionLink variant="plain" href="/">처음으로</ActionLink>
      </Actions>
      {open && <ConfirmDialog screen={screen} onCancel={() => setOpen(false)} onConfirm={save} />}
    </Flow>
  );
}
