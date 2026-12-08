import { accountOf, createAccount, sessionUid, startSession } from "@/lib/accounts";

/** Create an account. A guest who does this keeps everything they did as a guest. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { name?: unknown; email?: unknown; password?: unknown };
  const uid = await sessionUid();
  const guestId = uid && accountOf(uid)?.guest ? uid : undefined;
  const made = createAccount({ name: String(b.name ?? ""), email: String(b.email ?? ""), password: String(b.password ?? "") }, guestId);
  if ("error" in made) return Response.json({ error: made.error }, { status: 400 });
  await startSession(made.account.id);
  return Response.json({ ok: true });
}
