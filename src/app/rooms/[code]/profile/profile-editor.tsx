"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useState, type FormEvent } from "react";
import { PreviewRoom, savePreview } from "@/app/_preview/room";
import { ActionLink, Actions, Bar, Button, Field, Flow } from "@/components/ui";
import { GameError, gameRequest, type MeState, type Profile } from "@/lib/game";

type ProfileFormProps = {
  code: string;
  profile?: Profile | null;
  onSave: (profile: Profile) => Promise<void> | void;
};

function ProfileForm({ code, profile, onSave }: ProfileFormProps) {
  const router = useRouter();
  const lobby = "/rooms/" + code;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useLayoutEffect(() => () => setPending(false), []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const values = {
      likes: String(form.get("likes")).trim(),
      habits: String(form.get("habits")).trim(),
      avoid: String(form.get("avoid")).trim(),
    };
    setPending(true);
    setError("");
    try {
      await onSave(values);
      router.replace(lobby);
    } catch (err) {
      if (err instanceof GameError && err.code === "wrong_phase") {
        router.replace(lobby + "/role");
        return;
      }
      setError(err instanceof GameError ? err.message : "취향을 저장하지 못했어요. 다시 시도해 주세요.");
      setPending(false);
    }
  }

  return (
    <Flow onSubmit={save}>
      <Bar title="취향 프로필" back={lobby} />
      <div className="content">
        <div>
          <h1>내 산타에게 힌트를 주세요</h1>
          <p>좋아하는 것과 평소 습관을 알려 주세요!</p>
        </div>
        <fieldset disabled={pending} className="grid gap-6">
          <Field name="likes" label="좋아하는 것" placeholder="예: 커피" maxLength={200} defaultValue={profile?.likes} />
          <Field name="habits" label="평소 습관" placeholder="예: 늦잠" maxLength={200} defaultValue={profile?.habits} />
          <Field name="avoid" label="피하고 싶은 선물" placeholder="예: 향이 강한 제품" maxLength={200}
            hint="피하고 싶은 선물이 없다면 ‘없음’이라고 적어 주세요." defaultValue={profile?.avoid} />
        </fieldset>
      </div>
      <Actions>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" loading={pending}>취향 저장하기</Button>
      </Actions>
    </Flow>
  );
}

function LiveProfile({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>();
  const [error, setError] = useState("");
  const endpoint = "/api/rooms/" + roomId;

  useLayoutEffect(() => {
    const controller = new AbortController();
    gameRequest<MeState>(endpoint + "/me", "GET", undefined, controller.signal).then(me => {
      if (controller.signal.aborted) return;
      if (me.outgoing) {
        router.replace("/rooms/" + roomId + "/role");
        return;
      }
      setProfile(me.profile);
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof GameError ? err.message : "취향을 불러오지 못했어요.");
    });
    return () => {
      controller.abort();
      setProfile(undefined);
      setError("");
    };
  }, [endpoint, roomId, router]);

  async function save(values: Profile) {
    try {
      await gameRequest(endpoint + "/profile", "PUT", values);
    } catch (err) {
      if (err instanceof GameError && !["internal", "network"].includes(err.code)) throw err;
      // The response may have been lost after commit. Check before retrying this PUT.
      const { profile } = await gameRequest<MeState>(endpoint + "/me");
      if (profile?.likes !== values.likes || profile.habits !== values.habits || profile.avoid !== values.avoid) {
        throw err;
      }
    }
  }

  if (error) {
    return (
      <section className="content">
        <p role="alert">{error}</p>
        <ActionLink href={"/rooms/" + roomId}>대기실로 돌아가기</ActionLink>
      </section>
    );
  }
  if (profile === undefined) return <p role="status" className="content">취향을 확인하고 있어요…</p>;
  return <ProfileForm code={roomId} profile={profile} onSave={save} />;
}

export function ProfileEditor({ roomId }: { roomId?: string }) {
  if (roomId) return <LiveProfile roomId={roomId} />;
  return (
    <PreviewRoom>{({ code, room, me }) => {
      if (!me) return <ActionLink className="m-5" href={"/join/" + code}>초대장 열기</ActionLink>;
      return (
        <ProfileForm code={code} profile={me.profile} onSave={profile => {
          const members = room.members.map(member =>
            member.nickname === me.nickname ? { ...member, ready: true } : member
          );
          savePreview({ code, room: { ...room, members }, me: { ...me, profile } });
        }} />
      );
    }}</PreviewRoom>
  );
}
