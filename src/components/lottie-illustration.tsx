"use client";

import type { AnimationItem } from "lottie-web";
import { useEffect, useRef } from "react";

type Props = {
  src: string;
  className: string;
  stillFrame: number;
};

export function LottieIllustration({ src, className, stillFrame }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current!;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    let animation: AnimationItem | undefined;

    function syncMotion() {
      if (motion.matches) animation?.goToAndStop(stillFrame, true);
      else animation?.goToAndPlay(0, true);
    }

    async function load() {
      const [{ default: lottie }, response] = await Promise.all([
        import("lottie-web/build/player/lottie_light"),
        fetch(src, { signal: controller.signal }),
      ]);
      if (!response.ok) return;
      const animationData = await response.json();
      if (controller.signal.aborted) return;

      animation = lottie.loadAnimation({
        container, animationData, renderer: "svg", loop: false, autoplay: false,
      });
      animation.addEventListener("complete", () => animation?.goToAndStop(stillFrame, true));
      motion.addEventListener("change", syncMotion);
      syncMotion();
    }

    // Leave the static fallback in place if the player or artwork is unavailable.
    void load().catch(() => animation?.destroy());
    return () => {
      controller.abort();
      motion.removeEventListener("change", syncMotion);
      animation?.destroy();
    };
  }, [src, stillFrame]);

  return <div ref={ref} className={className} aria-hidden="true" />;
}
