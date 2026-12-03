import type { FieldId, Job, QuestionItem } from "./types";
import { CURATED_QUESTIONS } from "./seed";
import hfQuestions from "@/data/questions.hf.json";

/**
 * Field-namespaced retrieval over the question bank.
 * Prototype: keyword overlap + recency + company boost.
 * Production: Voyage embeddings in Supabase pgvector, same scoring on top.
 */
const BANK: QuestionItem[] = [...CURATED_QUESTIONS, ...(hfQuestions as QuestionItem[])];

const STOP = new Set("the a an and or of to in for on with is are be you your how what why when which this that it as at by from we our will would can do does".split(" "));

function tokens(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9+#. ]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t));
}

function recencyBoost(askedOn?: string) {
  if (!askedOn) return 0.6;
  const [y, m] = askedOn.split("-").map(Number);
  const months = (2026 - y) * 12 + (12 - (m || 6));
  return Math.pow(0.5, months / 12) + 0.4; // 12-month half-life
}

export function retrieve(field: FieldId, job: Job, k = 10, focus: string[] = []): QuestionItem[] {
  const query = new Set(tokens([job.title, job.summary, ...job.requirements, ...job.keyterms].join(" ")));
  const softSkills = new Set(["ownership", "collaboration", "motivation", "communication", "fit"]);
  const scored = BANK.filter(
    // Public datasets are used for technical questions only; behavioural questions come from curated, dated sources.
    (q) => (q.field === field || q.field === "behavioural") && (q.verified || !softSkills.has(q.competency)),
  ).map((q) => {
    const qt = tokens(q.text);
    const overlap = qt.filter((t) => query.has(t)).length;
    let score = overlap * 1.0 + recencyBoost(q.askedOn);
    if (q.company && job.companySlug && q.company === job.companySlug) score += 2;
    if (focus.includes(q.competency)) score += 1.5;
    score += q.verified ? 1.5 : -0.5;
    if (q.field === "behavioural" && field !== "behavioural") score -= 0.8;
    return { q, score };
  });
  scored.sort((a, b) => b.score - a.score);
  // Keep variety across competencies.
  const out: QuestionItem[] = [];
  const perComp: Record<string, number> = {};
  for (const { q } of scored) {
    if ((perComp[q.competency] ?? 0) >= 3) continue;
    perComp[q.competency] = (perComp[q.competency] ?? 0) + 1;
    out.push(q);
    if (out.length >= k) break;
  }
  return out;
}

export function questionsForCompany(slug: string) {
  return BANK.filter((q) => q.company === slug).sort((a, b) => (b.askedOn ?? "").localeCompare(a.askedOn ?? ""));
}

export function bankStats() {
  const byField: Record<string, number> = {};
  for (const q of BANK) byField[q.field] = (byField[q.field] ?? 0) + 1;
  return { total: BANK.length, byField, curated: CURATED_QUESTIONS.length, public: (hfQuestions as QuestionItem[]).length };
}
