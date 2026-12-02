/** Small, quiet radar chart (0–3 scale). Two series: first and latest. */
export function Radar({
  axes,
  latest,
  first,
  size = 280,
}: {
  axes: string[];
  latest: number[];
  first?: number[];
  size?: number;
}) {
  const c = size / 2;
  const r = size / 2 - 48;
  const n = axes.length;
  const pt = (i: number, v: number) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const rr = (v / 3) * r;
    return [c + rr * Math.cos(a), c + rr * Math.sin(a)];
  };
  const poly = (vals: number[]) => vals.map((v, i) => pt(i, Math.max(0.15, v)).join(",")).join(" ");
  if (n < 3) return null;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" style={{ maxWidth: size }} role="img" aria-label="Areas overview">
      {[1, 2, 3].map((ring) => (
        <polygon key={ring} points={axes.map((_, i) => pt(i, ring).join(",")).join(" ")} fill="none" stroke="var(--color-line)" />
      ))}
      {axes.map((_, i) => {
        const [x, y] = pt(i, 3);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="var(--color-line)" />;
      })}
      {first && <polygon points={poly(first)} fill="none" stroke="var(--color-line-strong)" strokeDasharray="4 4" />}
      <polygon points={poly(latest)} fill="rgba(91,118,97,0.18)" stroke="var(--color-sage)" strokeWidth={1.5} />
      {axes.map((a, i) => {
        const [x, y] = pt(i, 3.75);
        return (
          <text key={a} x={x} y={y} fontSize={11} textAnchor="middle" dominantBaseline="middle" fill="var(--color-ink-soft)">
            {a.length > 18 ? `${a.slice(0, 17)}…` : a}
          </text>
        );
      })}
    </svg>
  );
}
