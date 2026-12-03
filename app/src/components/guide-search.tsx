"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Badge, Card, Chip, Input } from "./ui";

export interface GuideEntry {
  key: string;
  href: string;
  title: string;
  team: string;
  level: string;
  company: string;
  industry: string;
  location: string;
  field: string;
  fieldLabel: string;
  rounds: { label: string; simulated: boolean }[];
  reports: number;
  updated: string;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

function RoundPill({ label, simulated }: { label: string; simulated: boolean }) {
  return simulated ? (
    <span className="rounded-full bg-paper-deep px-2 py-0.5 text-ink-soft">{label}</span>
  ) : (
    <span className="rounded-full border border-dashed border-line-strong px-2 py-0.5 text-muted" title="Online assessment, not simulated">
      {label}
    </span>
  );
}

export function GuideSearch({ entries, initialQuery = "" }: { entries: GuideEntry[]; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const [field, setField] = useState("");

  const fields = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of entries) seen.set(e.field, e.fieldLabel);
    return [...seen.entries()];
  }, [entries]);

  const shown = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return entries.filter((e) => {
      if (field && e.field !== field) return false;
      const hay = norm([e.title, e.team, e.level, e.company, e.industry, e.location, e.fieldLabel, ...e.rounds.map((r) => r.label)].join(" "));
      return words.every((w) => hay.includes(w));
    });
  }, [entries, q, field]);
  const companies = new Set(shown.map((e) => e.company)).size;

  return (
    <div className="space-y-4">
      <div className="relative">
        <svg className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by company, role, field or city"
          aria-label="Search company guides"
          className="pl-10"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Chip selected={!field} onClick={() => setField("")}>All fields</Chip>
        {fields.map(([id, label]) => (
          <Chip key={id} selected={field === id} onClick={() => setField(field === id ? "" : id)}>
            {label}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
        <span>
          {shown.length} {shown.length === 1 ? "role" : "roles"} at {companies} {companies === 1 ? "company" : "companies"}
        </span>
        <span className="flex items-center gap-2 text-[13px]">
          <RoundPill label="Online test" simulated={false} /> listed so you know it&apos;s coming, not simulated
        </span>
      </div>

      {shown.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {shown.map((e) => (
            <Link key={e.key} href={e.href}>
              <Card className="flex h-full flex-col transition-colors hover:border-line-strong">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium">{e.title}</div>
                    <div className="text-sm text-ink-soft">
                      {e.company} · {e.team} · {e.location}
                    </div>
                  </div>
                  <Badge className="shrink-0">{e.fieldLabel}</Badge>
                </div>
                <ol className="mt-3 flex flex-1 flex-wrap content-start items-center gap-1.5 text-[13px]" aria-label="Hiring process">
                  {e.rounds.map((r, i) => (
                    <li key={r.label + i} className="flex items-center gap-1.5">
                      {i > 0 && <span className="text-muted" aria-hidden>→</span>}
                      <RoundPill {...r} />
                    </li>
                  ))}
                </ol>
                <div className="mt-3 text-xs text-muted">
                  {e.industry} · {e.level} · {e.reports} reports · updated {e.updated}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card className="text-[15px] text-ink-soft">
          No guides match that yet. You can still paste any job description in{" "}
          <Link href="/practice" className="text-accent hover:underline">Practise</Link>, and we&apos;ll use the usual process for the field.
        </Card>
      )}
    </div>
  );
}
