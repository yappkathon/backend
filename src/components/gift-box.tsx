"use client";

import type { AnimationItem } from "lottie-web";
import { useEffect, useRef, useState } from "react";
import styles from "./gift-box.module.css";

export function GiftBox() {
  const container = useRef<HTMLSpanElement>(null);
  const [player, setPlayer] = useState<AnimationItem | null>(null);
  const [playCount, setPlayCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let animation: AnimationItem | undefined;

    async function load() {
      const [{ default: lottie }, response] = await Promise.all([
        import("lottie-web/build/player/lottie_light"),
        fetch("/lottie/gift-to-clock.json", { signal: controller.signal }),
      ]);
      if (!response.ok) throw new Error("Failed to load gift animation");
      const animationData = await response.json();
      if (controller.signal.aborted || !container.current) return;

      animation = lottie.loadAnimation({
        container: container.current,
        renderer: "svg",
        animationData,
        autoplay: false,
        loop: false,
      });
      setPlayer(animation);
    }

    void load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      animation?.destroy();
    };
  }, []);

  // A tap while the player loads should still open the box once it's ready.
  useEffect(() => {
    if (!player || !playCount) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const showClock = () => player.goToAndStop(player.totalFrames - 1, true);

    if (motion.matches) return showClock();
    player.goToAndPlay(0, true);
    motion.addEventListener("change", showClock, { once: true });
    return () => motion.removeEventListener("change", showClock);
  }, [player, playCount]);

  if (failed) return <span className={styles.box} role="img" aria-label="선물 상자" />;

  return (
    <button
      type="button"
      className={styles.box}
      aria-label={playCount ? "선물 상자 다시 열기" : "선물 상자 열기"}
      onClick={() => {
        if (player?.isPaused || !playCount) setPlayCount(count => count + 1);
      }}
    >
      <span ref={container} className={styles.animation} aria-hidden="true" />
    </button>
  );
}
