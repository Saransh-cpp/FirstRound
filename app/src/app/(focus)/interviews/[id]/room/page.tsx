import { notFound, redirect } from "next/navigation";
import { Room } from "@/components/room/room";
import { userDB } from "@/lib/accounts";
import { fieldCompetencies } from "@/lib/fields";
import { googleVoiceOn } from "@/lib/google-voice";

export default async function RoomPage(props: PageProps<"/interviews/[id]/room">) {
  const { id } = await props.params;
  const { db } = await userDB();
  const iv = db.interviews[id];
  if (!iv) notFound();
  if (!db.profile.cv) redirect("/");
  if (iv.status === "grading" || iv.status === "done") redirect(`/interviews/${id}/report`);
  const persona = db.personas[iv.personaId];
  const area = iv.drillCompetency && (fieldCompetencies(iv.job.field).find((c) => c.id === iv.drillCompetency)?.label ?? iv.drillCompetency);
  return (
    <Room
      id={iv.id}
      persona={{ displayName: persona.displayName, role: persona.role, headline: persona.headline, kind: persona.kind, voiceHint: persona.voiceHint }}
      jobTitle={area ? `Practice round: ${area}` : iv.job.title}
      company={iv.job.company}
      planReady={!!iv.plan}
      minutes={iv.durationMin}
      googleVoice={googleVoiceOn()}
      stages={(iv.plan?.stages ?? []).map((s) => ({ id: s.id, label: s.label }))}
      initialStageIndex={iv.stageIndex}
      initialTurns={iv.turns.map((t) => ({ id: t.id, speaker: t.speaker, text: t.text }))}
      settings={{ speakingRate: db.profile.settings.speakingRate, naturalVoice: db.profile.settings.naturalVoice }}
      language={db.profile.language}
      livekitConfigured={!!(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET)}
      startedAt={iv.startedAt ?? null}
    />
  );
}
