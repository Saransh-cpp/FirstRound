import type { Interview, Level, Report } from "./types";

export const READINESS: Record<Report["readiness"], { label: string; tone: "sage" | "sand" | "neutral"; text: string }> = {
  building: { label: "Building", tone: "neutral", text: "You're building the basics. Regular short sessions help most." },
  nearly: { label: "Nearly there", tone: "sand", text: "Solid foundations. A few specific areas will make the difference." },
  ready: { label: "Ready", tone: "sage", text: "You're interviewing at a strong level for this role." },
};

export function fmtDate(iso?: string) {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function fmtMonth(ym?: string) {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function sessionsThisWeek(ivs: Interview[]) {
  const weekAgo = Date.now() - 7 * 86400000;
  const done = ivs.filter((iv) => iv.startedAt && new Date(iv.startedAt).getTime() > weekAgo && iv.turns.some((t) => t.speaker === "candidate"));
  const days = new Set(done.map((iv) => iv.startedAt!.slice(0, 10)));
  return { sessions: done.length, days: days.size };
}

export function daysUntil(date?: string) {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
}

/** Short professional line for cards: "Previously Paystream AG, Alpbyte · EPFL". */
export function backgroundLine(p: { experience: { org: string }[]; education: { school: string }[] }) {
  const current = p.experience[0]?.org;
  const previous = [...new Set(p.experience.slice(1).map((e) => e.org).filter((o) => o && o !== current))].slice(0, 2);
  const school = p.education[0]?.school;
  return [previous.length ? `Previously ${previous.join(", ")}` : "", school ?? ""].filter(Boolean).join(" · ");
}

export const LEVEL_LABEL: Record<Level, string> = {
  intern: "Internship",
  new_grad: "Graduate",
  junior: "Junior",
  mid: "Mid-level",
  senior: "Senior",
};
