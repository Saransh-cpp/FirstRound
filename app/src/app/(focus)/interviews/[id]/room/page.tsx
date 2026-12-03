import { notFound, redirect } from "next/navigation";
import { Room } from "@/components/room/room";
import { readDB } from "@/lib/db";
import { FIELDS } from "@/lib/fields";

export default async function RoomPage(props: PageProps<"/interviews/[id]/room">) {
  const { id } = await props.params;
  const db = readDB();
  const iv = db.interviews[id];
  if (!iv) notFound();
  if (iv.status === "planning" || iv.status === "ready") redirect(`/invites/${id}`);
  if (iv.status === "grading" || iv.status === "done") redirect(`/interviews/${id}/report`);
  const persona = db.personas[iv.personaId];
  return (
    <Room
      id={iv.id}
      persona={{ displayName: persona.displayName, role: persona.role, headline: persona.headline, kind: persona.kind, voiceHint: persona.voiceHint }}
      candidateName={db.profile.name}
      jobTitle={iv.job.title}
      company={iv.job.company}
      roundLabel={iv.round?.label}
      modelName={iv.models.interviewer}
      stages={(iv.plan?.stages ?? []).map((s) => ({ id: s.id, label: s.label }))}
      initialStageIndex={iv.stageIndex}
      initialTurns={iv.turns.map((t) => ({ id: t.id, speaker: t.speaker, text: t.text }))}
      medium={iv.medium}
      mode={iv.mode}
      settings={db.profile.settings}
      language={db.profile.language}
      workspace={FIELDS[iv.job.field].workspace}
      livekitConfigured={!!(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET)}
      timed={iv.timed}
      durationMin={iv.durationMin}
      deadlineAt={iv.deadlineAt ?? null}
    />
  );
}
