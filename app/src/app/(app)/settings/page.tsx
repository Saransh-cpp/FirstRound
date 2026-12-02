import { PageHeader } from "@/components/ui";
import { SettingsForm } from "@/components/settings-form";
import { readDB } from "@/lib/db";
import { backend, BACKEND_LABEL } from "@/lib/claude";

export default function Settings() {
  const db = readDB();
  const livekit = !!(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" />
      <SettingsForm profile={db.profile} backendLabel={BACKEND_LABEL[backend()]} offline={backend() === "offline"} livekit={livekit} />
    </div>
  );
}
