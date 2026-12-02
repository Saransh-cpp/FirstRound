"use client";

import { useEffect, useRef, type MutableRefObject } from "react";
import type { Phase } from "./engine";

/**
 * A calm presence for the interviewer. It breathes slowly when idle and moves
 * gently with the voice. No harsh motion; respects reduced-motion settings.
 */
export function Orb({ phase, levelRef, size = 220 }: { phase: Phase; levelRef: MutableRefObject<number>; size?: number }) {
  const inner = useRef<HTMLDivElement>(null);
  const smooth = useRef(0);

  useEffect(() => {
    let raf = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => {
      smooth.current += (levelRef.current - smooth.current) * 0.15;
      if (inner.current && !reduce) {
        inner.current.style.transform = `scale(${1 + smooth.current * 0.12})`;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [levelRef]);

  const speaking = phase === "speaking";
  const listening = phase === "listening";
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }} aria-hidden>
      <div
        className="absolute inset-0 rounded-full animate-breathe"
        style={{
          background: speaking
            ? "radial-gradient(circle at 50% 45%, rgba(165,90,60,0.16), rgba(165,90,60,0) 70%)"
            : "radial-gradient(circle at 50% 45%, rgba(91,118,97,0.14), rgba(91,118,97,0) 70%)",
          transition: "background 600ms ease",
        }}
      />
      <div
        ref={inner}
        className="rounded-full"
        style={{
          width: size * 0.56,
          height: size * 0.56,
          background: speaking
            ? "radial-gradient(circle at 35% 30%, #e7c3ae, #c08463 55%, #a55a3c)"
            : listening
              ? "radial-gradient(circle at 35% 30%, #dfe8dd, #a9bda9 55%, #7f9a84)"
              : "radial-gradient(circle at 35% 30%, #efe9df, #d9cfbf 55%, #c4b8a5)",
          boxShadow: "0 10px 40px rgba(60, 45, 30, 0.10)",
          transition: "background 600ms ease",
          willChange: "transform",
        }}
      />
    </div>
  );
}
