import type { Interview } from "@/lib/types";
import { cx } from "./ui";

/** The whole conversation, folded away, with the speech-recognition fixes made before grading. */
export function TranscriptCard({ iv, interviewer }: { iv: Pick<Interview, "turns" | "corrections">; interviewer: string }) {
  return (
    <details className="group rounded-3xl border border-line bg-card shadow-card">
      <summary className="flex items-center justify-between px-5 py-4">
        <span className="font-medium">Transcript</span>
        <span className="text-sm text-muted group-open:hidden">Show</span>
        <span className="hidden text-sm text-muted group-open:inline">Hide</span>
      </summary>
      <div className="space-y-4 border-t border-line px-5 py-4">
        {iv.turns.map((t) => (
          <div key={t.id} className="text-[15px]">
            <span className={cx("font-medium", t.speaker === "candidate" && "text-accent-strong")}>{t.speaker === "interviewer" ? interviewer : "You"}</span>
            <p className="mt-0.5 text-ink-soft">{t.corrected ?? t.text}</p>
          </div>
        ))}
        {!!iv.corrections?.length && (
          <p className="border-t border-line pt-3 text-[13px] text-muted">
            Before grading, we fixed what the speech recognition most likely misheard:{" "}
            {[...new Map(iv.corrections.map((c) => [`${c.from}→${c.to}`, c])).values()].map((c, i) => (
              <span key={i}>
                {i > 0 && ", "}“{c.from}” → “{c.to}”
              </span>
            ))}
            .
          </p>
        )}
      </div>
    </details>
  );
}
