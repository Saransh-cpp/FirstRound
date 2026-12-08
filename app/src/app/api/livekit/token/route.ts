import { withUser } from "@/lib/accounts";
import { AccessToken, RoomAgentDispatch, RoomConfiguration } from "livekit-server-sdk";
import { getInterview, readDB } from "@/lib/db";

const AGENT_NAME = "firstround-interviewer";

/** Mints a LiveKit token and dispatches the Python interview agent into the room. */
export const GET = withUser(async (req: Request) => {
  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return Response.json({ configured: false });

  const id = new URL(req.url).searchParams.get("interview") ?? "";
  const iv = getInterview(id);
  if (!iv) return Response.json({ error: "Interview not found." }, { status: 404 });
  const persona = readDB().personas[iv.personaId];

  const at = new AccessToken(key, secret, { identity: `candidate-${id}`, name: "Candidate", ttl: "30m" });
  const room = `${id}-${Date.now().toString(36)}`;
  at.addGrant({ room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true });
  at.roomConfig = new RoomConfiguration({
    agents: [
      new RoomAgentDispatch({
        agentName: AGENT_NAME,
        metadata: JSON.stringify({
          interviewId: id,
          appUrl: process.env.FR_APP_URL ?? new URL(req.url).origin,
          voice: persona?.voiceHint ?? "female",
          keyterms: iv.job.keyterms.slice(0, 20),
          language: readDB().profile.language,
        }),
      }),
    ],
  });
  return Response.json({ configured: true, url, token: await at.toJwt(), room });
});
