import { PageHeader } from "@/components/ui";
import { SettingsForm } from "@/components/settings-form";
import { readDB } from "@/lib/db";

export default function Settings() {
  const db = readDB();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" />
      <SettingsForm profile={db.profile} />
    </div>
  );
}
