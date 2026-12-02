import { readDB, resetDB } from "@/lib/db";

export async function GET() {
  return new Response(JSON.stringify(readDB(), null, 2), {
    headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="firstround-data.json"' },
  });
}

export async function DELETE() {
  resetDB();
  return Response.json({ ok: true });
}
