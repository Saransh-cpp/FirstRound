import { Badge, Card, Level, PageHeader, SectionTitle, Stat } from "@/components/ui";
import { CAMPUS_COHORT as C } from "@/lib/seed";

export default function Campus() {
  const max = Math.max(...C.byField.map((f) => f.students));
  return (
    <div className="space-y-12">
      <PageHeader title="Career services" description={`${C.name}. Students choose to share their progress with their school; individual transcripts are never shown here.`} />
      <div className="grid gap-6 sm:grid-cols-3">
        <Card><Stat label="Active students" value={`${C.active} / ${C.seats}`} /></Card>
        <Card><Stat label="Sessions this month" value={C.sessionsThisMonth} /></Card>
        <Card><Stat label="Average sessions per active student" value={(C.sessionsThisMonth / C.active).toFixed(1)} /></Card>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <SectionTitle>Students by field</SectionTitle>
          <div className="space-y-3">
            {C.byField.map((f) => (
              <div key={f.field}>
                <div className="flex justify-between text-[15px]"><span>{f.field}</span><span className="text-muted">{f.students}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-line"><div className="h-1.5 rounded-full bg-sage" style={{ width: `${(f.students / max) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <SectionTitle hint="Average level across the cohort's latest interviews.">Where the cohort stands</SectionTitle>
          <div className="space-y-3">
            {C.competencies.map((c) => (
              <div key={c.label} className="flex items-center justify-between gap-3">
                <span className="text-[15px]">{c.label}</span>
                <Level level={Math.round(c.level)} />
              </div>
            ))}
          </div>
        </Card>
      </div>
      <section>
        <SectionTitle>Assignments</SectionTitle>
        <Card className="divide-y divide-line p-0">
          {C.assignments.map((a) => (
            <div key={a.title} className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
              <div>
                <div className="text-[15px]">{a.title}</div>
                <div className="text-sm text-muted">Due {a.due}</div>
              </div>
              <Badge>{a.done} completed</Badge>
            </div>
          ))}
        </Card>
      </section>
    </div>
  );
}
