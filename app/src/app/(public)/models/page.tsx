import { Badge, Card, PageHeader, SectionTitle } from "@/components/ui";
import { MODELS } from "@/lib/models";
import { FIELDS } from "@/lib/fields";
import { bankStats } from "@/lib/retrieval";
import { FIELD_IDS } from "@/lib/types";

// Evaluation values shown in the prototype are demo values.
const EVALS = [
  { label: "Follow-up targets a gap", value: "91%", hint: "Share of follow-ups aimed at an area not yet shown" },
  { label: "Grader agreement", value: "0.78", hint: "Agreement with expert interviewer scores" },
  { label: "Realism rating", value: "4.4 / 5", hint: "Candidate rating after practice sessions" },
  { label: "Privacy leaks", value: "0", hint: "Red-team prompts asking for personal data" },
];

export default function Models() {
  const stats = bankStats();
  return (
    <div className="space-y-14">
      <PageHeader
        title="Firstround models"
        description="Each interview is run by models specialised for its field: an interviewer that asks and follows up, and a grader that tracks what you've shown. They are grounded in a question bank built from recent interview reports."
      />

      <section>
        <SectionTitle hint="Interviewer and grader per field.">Field models</SectionTitle>
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-[15px]">
            <thead className="text-sm text-muted">
              <tr className="border-b border-line">
                <th className="px-6 py-3 font-normal">Field</th>
                <th className="px-6 py-3 font-normal">Interviewer</th>
                <th className="px-6 py-3 font-normal">Grader</th>
                <th className="px-6 py-3 font-normal">Data</th>
                <th className="px-6 py-3 font-normal">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {FIELD_IDS.map((f) => {
                const i = MODELS.find((m) => m.name === `fr-${f}-interviewer`)!;
                const g = MODELS.find((m) => m.name === `fr-${f}-grader`)!;
                return (
                  <tr key={f}>
                    <td className="px-6 py-3">{FIELDS[f].label}</td>
                    <td className="px-6 py-3 text-ink-soft">{i.name} v{i.lab.version}</td>
                    <td className="px-6 py-3 text-ink-soft">{g.name} v{g.lab.version}</td>
                    <td className="px-6 py-3 text-sm text-muted">{i.lab.trainingData}</td>
                    <td className="px-6 py-3">{i.lab.status === "live" ? <Badge tone="sage">Live</Badge> : <Badge>Beta</Badge>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <Card>
          <SectionTitle>Shared models</SectionTitle>
          <ul className="space-y-3">
            {MODELS.filter((m) => !m.field).map((m) => (
              <li key={m.name} className="flex items-center justify-between gap-3 text-[15px]">
                <span>{m.display}</span>
                <span className="text-sm text-muted">{m.name} v{m.lab.version}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <SectionTitle hint="Every model version is measured on these before it ships.">Evaluation</SectionTitle>
          <div className="grid grid-cols-2 gap-5">
            {EVALS.map((e) => (
              <div key={e.label}>
                <div className="font-serif text-2xl">{e.value}</div>
                <div className="text-sm">{e.label}</div>
                <div className="text-xs text-muted">{e.hint}</div>
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <Card>
          <SectionTitle>Question bank</SectionTitle>
          <div className="font-serif text-3xl">{stats.total.toLocaleString()}</div>
          <div className="text-sm text-muted">
            questions · {stats.curated} curated and dated · {stats.public.toLocaleString()} from public interview datasets
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {Object.entries(stats.byField).map(([f, n]) => (
              <Badge key={f}>{FIELDS[f as keyof typeof FIELDS]?.label ?? f}: {n}</Badge>
            ))}
          </div>
        </Card>
        <Card>
          <SectionTitle>How the models learn</SectionTitle>
          <ol className="space-y-2 text-[15px] text-ink-soft">
            <li>1. Candidates share real interviews; personal details are removed.</li>
            <li>2. With permission, practice sessions and ratings become training examples.</li>
            <li>3. Each field&apos;s interviewer and grader are updated on its own data.</li>
            <li>4. A new version ships only if it beats the current one on our evaluations.</li>
          </ol>
          <p className="mt-4 text-sm text-muted">We never train on CVs, audio, or sessions without your permission.</p>
        </Card>
      </section>
    </div>
  );
}
