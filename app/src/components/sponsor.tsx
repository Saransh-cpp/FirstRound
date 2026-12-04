/** House ad slot for profiles without a plan after the free week. Never shown in the interview flow. */
export function SponsorCard() {
  return (
    <aside className="rounded-2xl border border-dashed border-line-strong bg-paper px-6 py-4 text-sm text-ink-soft">
      <span className="mr-2 text-xs uppercase tracking-wide text-muted">Sponsored</span>
      Engineering career fair · Lausanne · 12 March. Meet 80 companies hiring interns and graduates.
    </aside>
  );
}
