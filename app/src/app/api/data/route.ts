import { accountOf, deleteAccount, endSession, withUser } from "@/lib/accounts";
import { readDB } from "@/lib/db";
import { currentUid } from "@/lib/tenant";

/** A copy of everything stored for this account. */
export const GET = withUser(async () => {
  // A guest's feedback is locked until they create an account, and this file would hold it.
  if (accountOf(currentUid()!)?.guest) return Response.json({ error: "Create an account first." }, { status: 403 });
  return new Response(JSON.stringify(readDB(), null, 2), {
    headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="firstround-data.json"' },
  });
});

/** Delete the account: its CV, its interviews, and the sign-in itself. */
export const DELETE = withUser(async () => {
  deleteAccount(currentUid()!);
  await endSession();
  return Response.json({ ok: true });
});
