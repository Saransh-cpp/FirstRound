"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";

/** A short, reassuring microphone check. */
export function MicCheck() {
  const [state, setState] = useState<"idle" | "listening" | "ok" | "denied" | "insecure">("idle");
  const [level, setLevel] = useState(0);
  const stop = useRef<() => void>(() => {});
  // Each test gets a number, so a double-click can't leave an earlier microphone open.
  const run = useRef(0);

  useEffect(
    () => () => {
      run.current++;
      stop.current();
    },
    [],
  );

  async function start() {
    if (!window.isSecureContext || !navigator.mediaDevices) return setState("insecure");
    // "Test again" while a test is still running: close the old one first.
    stop.current();
    const mine = ++run.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (mine !== run.current) return stream.getTracks().forEach((t) => t.stop());
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let raf = 0;
      let heard = 0;
      setState("listening");
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        const rms = Math.sqrt(sum / data.length);
        setLevel(Math.min(1, rms * 6));
        if (rms > 0.04) heard++;
        if (heard > 20) setState("ok");
        raf = requestAnimationFrame(tick);
      };
      tick();
      // Runs after 8 seconds, on "Test again" and when the page closes: only the first call does anything.
      const end = setTimeout(() => {
        stop.current();
        setLevel(0);
        setState((s) => (s === "listening" ? "idle" : s));
      }, 8000);
      stop.current = () => {
        stop.current = () => {};
        clearTimeout(end);
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        if (ctx.state !== "closed") void ctx.close().catch(() => {});
      };
    } catch {
      setState("denied");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button variant="secondary" onClick={start} disabled={state === "listening"}>
        {state === "ok" ? "Test again" : "Test microphone"}
      </Button>
      <div className="flex h-6 items-end gap-1" aria-hidden>
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <span
            key={i}
            className="w-1.5 rounded-full bg-sage transition-all duration-100"
            style={{ height: `${Math.max(4, Math.min(24, level * 24 * (1 - Math.abs(i - 3) * 0.18)))}px`, opacity: level > 0.02 ? 1 : 0.3 }}
          />
        ))}
      </div>
      <span className="text-sm text-ink-soft">
        {state === "idle" && "Say a few words to check your microphone."}
        {state === "listening" && "Listening… say something."}
        {state === "ok" && "Your microphone works."}
        {state === "denied" && "We can't access the microphone. You can allow it in your browser, or type your answers instead."}
        {state === "insecure" && "Your browser only allows the microphone on a secure (https) connection. You can type your answers instead."}
      </span>
    </div>
  );
}
