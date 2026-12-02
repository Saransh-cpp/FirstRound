import { newId, updateDB } from "@/lib/db";
import { requireProfile } from "@/lib/guard";
import type { FieldId, Goal } from "@/lib/types";

export async function POST(req: Request) {
  const denied = requireProfile();
  if (denied) return denied;
  const b = (await req.json()) as Partial<Goal>;
  if (!b.title?.trim()) return Response.json({ error: "Give your goal a name." }, { status: 400 });
  const goal: Goal = {
    id: newId("goal"),
    createdAt: new Date().toISOString(),
    title: b.title.trim(),
    company: (b.company ?? "").trim(),
    role: (b.role ?? "").trim(),
    field: b.field as FieldId | undefined,
    targetDate: b.targetDate || undefined,
    targetInterviews: Math.max(1, Math.min(50, Math.round(Number(b.targetInterviews) || 5))),
    jobAdText: b.jobAdText?.trim() || undefined,
    status: "active",
  };
  updateDB((db) => {
    db.goals[goal.id] = goal;
  });
  return Response.json({ goal });
}
