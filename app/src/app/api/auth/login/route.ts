import { checkPassword, moveGuestInto, sessionUid, startSession } from "@/lib/accounts";

/** Sign in. What a guest did before signing in (an interview, a CV) moves into their account. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
  const found = checkPassword(String(b.email ?? ""), String(b.password ?? ""));
  if ("error" in found) return Response.json({ error: found.error }, { status: 401 });
  const before = await sessionUid();
  if (before) moveGuestInto(before, found.account.id);
  await startSession(found.account.id);
  return Response.json({ ok: true });
}
