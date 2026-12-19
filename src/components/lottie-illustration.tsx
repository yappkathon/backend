"use client";

import type { AnimationItem } from "lottie-web";
import { useEffect, useRef } from "react";

type Props = {
  src: string;
  className: string;
  marker?: string;
  stillFrame?: number;
};

type Marker = { cm: string; tm: number; dr: number };

export function LottieIllustration({ src, className, marker, stillFrame }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current!;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    let animation: AnimationItem | undefined;

    function showStill() {
      if (animation) animation.goToAndStop(stillFrame ?? animation.totalFrames - 1, true);
    }

    function syncMotion() {
      if (motion.matches) showStill();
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

      const segment = marker
        ? animationData.markers?.find((item: Marker) => item.cm === marker)
        : undefined;
      if (marker && !segment) return;

      animation = lottie.loadAnimation({
        container, animationData, renderer: "svg", loop: false, autoplay: false,
        initialSegment: segment ? [segment.tm, segment.tm + segment.dr] : undefined,
      });
      animation.addEventListener("complete", showStill);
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
  }, [src, marker, stillFrame]);

  return <div ref={ref} className={className} aria-hidden="true" />;
}
