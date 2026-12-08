import type Anthropic from "@anthropic-ai/sdk";
import { isOffline, structured } from "./claude";
import {
  AssessmentSchema,
  CommitteeSchema,
  CorrectionsSchema,
  CvSchema,
  ExperienceSchema,
  JobSchema,
  PersonaSchema,
  PlanSchema,
  ReportSchema,
} from "./schemas";
import type { Interview, Job, ParsedCV, Persona, Profile, Report } from "./types";
import { COMPANIES, companyFor, findCompany, processFor, processLine } from "./companies";
import { fieldCompetencies, FIELDS, stageTemplate } from "./fields";
import { retrieve } from "./retrieval";
import { correctionSystem, graderSystem, plannerInput, plannerSystem, reportSystem } from "./prompts";
import { correctQuote } from "./corrections";
import { standardize } from "./grade";
import {
  mockAnalyzeJob,
  mockAssess,
  mockOpening,
  mockParseCv,
  mockPersonaFromText,
  mockPlanQuestions,
  mockReport,
} from "./mock";

export { companyFor };

// ---------- CV ----------

export async function parseCv(input: { text?: string; pdfBase64?: string }): Promise<ParsedCV> {
  if (isOffline()) return mockParseCv(input.text ?? "");
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.pdfBase64) {
    content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: input.pdfBase64 } });
  }
  content.push({
    type: "text",
    text: `${input.text ? `<cv>\n${input.text}\n</cv>\n` : ""}Extract a structured profile from this CV. Keep details short and factual.`,
  });
  const { data } = await structured("fr-parser", CvSchema, "You extract structured profiles from CVs. Do not invent information.", content);
  return data;
}

// ---------- Job (router) ----------

/** Reads a job ad. The candidate's own company and role, when given, win over what the ad says. */
export async function analyzeJob(text: string, given: { company?: string; title?: string } = {}): Promise<Job> {
  const known = [given.company && `Company: ${given.company}`, given.title && `Role: ${given.title}`].filter(Boolean).join("\n");
  const data = isOffline()
    ? mockAnalyzeJob(text ? `${text}\n\n${known}` : known)
    : (
        await structured(
          "fr-router",
          JobSchema,
          "You read job ads and route them to an interview field: swe, data, consulting, finance, quant (trading and quantitative research), product, hardware, research, or behavioural (for non-technical roles). When the candidate states the company or role, use exactly what they state.",
          `${known ? `<candidate_says>\n${known}\n</candidate_says>\n` : ""}<job_ad>\n${text.slice(0, 12000) || "(not provided)"}\n</job_ad>`,
        )
      ).data;
  const title = given.title || data.title;
  const name = given.company || data.company;
  const company = findCompany(name) ?? (given.company ? undefined : COMPANIES.find((c) => text.toLowerCase().includes(c.name.toLowerCase())));
  return { ...data, title, companySlug: company?.slug, company: company?.name ?? name };
}

// ---------- Persona (interviewer twin) ----------

const PSEUDONYMS = {
  female: ["Nora Keller", "Julia Brunner", "Elena Rossi", "Mia Schneider", "Laura Favre", "Ines Moreau"],
  male: ["Tom Huber", "Lukas Meier", "Paul Girard", "Nico Bianchi", "David Steiner", "Simon Roux"],
};

export async function buildPersona(pasted: string, job: Job): Promise<Omit<Persona, "id" | "createdAt">> {
  // Allow-list: only professional background leaves this function (roles,
  // employers, education, skills). Contact details and private life are dropped,
  // the pasted text isn't stored, and the display name is a pseudonym.
  const base = isOffline()
    ? mockPersonaFromText(pasted, job)
    : await structured(
        "fr-persona",
        PersonaSchema,
        "You turn the public professional profile of an interviewer (for example the text of a LinkedIn page) into a structured professional background: current role, previous roles with employers and years, education, skills and languages. Keep it factual and only use what the text says. Never include the person's name, contact details, photos, age, family, health, opinions or anything about their private life.",
        `<hiring_company>${job.company}</hiring_company>\n<role_applied_for>${job.title}</role_applied_for>\n<profile_text>\n${pasted.slice(0, 6000)}\n</profile_text>`,
      ).then(({ data }) => ({
        ...data,
        location: job.location,
        companySlug: job.companySlug,
        fields: [job.field],
        style: ["Professional"],
        impressedBy: ["Specific examples", "Clear reasoning"],
      }));
  const list = PSEUDONYMS[base.voiceHint];
  const displayName = list[Math.floor(Math.random() * list.length)];
  return {
    ...base,
    kind: "role_based",
    displayName,
    basedOn: "Modelled on the public profile you provided. The original text was not stored.",
  };
}

// ---------- Plan ----------

export async function generatePlan(iv: Interview, persona: Persona, profile: Profile) {
  const field = iv.job.field;
  const stages = stageTemplate(field, iv.durationMin, iv.drillCompetency, iv.round?.type);
  let competencies = fieldCompetencies(field);
  if (iv.drillCompetency) competencies = competencies.filter((c) => c.id === iv.drillCompetency).map((c) => ({ ...c, mustCover: true, weight: 1 }));
  if (iv.focus.length) competencies = competencies.map((c) => (iv.focus.includes(c.id) ? { ...c, mustCover: true } : c));
  const retrieved = retrieve(field, iv.job, 12, iv.focus);
  const company = companyFor(iv.job.companySlug);
  const proc = processFor(iv.job);
  const draft = { stages, competencies, questions: [], cvHooks: [], companyContext: "", opening: "" };
  const withStages: Interview = { ...iv, plan: draft };

  if (isOffline()) {
    const questions = mockPlanQuestions(stages, competencies, retrieved, iv.drillCompetency);
    const plan = {
      ...draft,
      questions,
      cvHooks: (profile.cv?.projects ?? []).slice(0, 2).map((p) => p.name),
      companyContext: company ? `${company.name}: ${processLine(proc.rounds)}` : "",
    };
    return { ...plan, opening: mockOpening({ ...iv, plan }, persona, company) };
  }

  const { data } = await structured("fr-planner", PlanSchema, plannerSystem(), plannerInput(withStages, persona, profile, retrieved, company));
  const validStage = new Set(stages.map((s) => s.id));
  return {
    stages,
    // Always the standard areas for this kind of interview, so grades compare from one interview to the next.
    competencies,
    questions: data.questions.filter((q) => validStage.has(q.stage)),
    cvHooks: data.cvHooks,
    companyContext: data.companyContext,
    opening: data.opening,
  };
}

// ---------- Grader ----------

export async function assessAnswer(iv: Interview, question: string, answer: string, competency?: string) {
  if (isOffline()) return { data: mockAssess(iv, answer, competency), usage: null };
  const coverage = Object.entries(iv.coverage)
    .map(([k, v]) => `${k}: ${v.level}`)
    .join(", ");
  const { data, usage } = await structured(
    iv.models.grader,
    AssessmentSchema,
    graderSystem(iv),
    `<coverage_so_far>${coverage || "none"}</coverage_so_far>
<stage>${iv.plan!.stages[Math.min(iv.stageIndex, iv.plan!.stages.length - 1)]?.label}</stage>
<question>${question}</question>
<answer>${answer}</answer>`,
  );
  data.updates = data.updates.map((u) => ({ ...u, level: Math.max(0, Math.min(3, Math.round(u.level))) }));
  return { data, usage };
}

// ---------- Speech-recognition errors, before the report ----------

/**
 * The words speech recognition most likely got wrong in the candidate's answers, judged from the whole
 * conversation, the CV and the job ad. Runs once, after the interview. Nothing here feeds the interviewer.
 */
export async function correctTranscript(iv: Interview, profile: Profile) {
  const cv = profile.cv;
  if (isOffline() || !iv.turns.some((t) => t.speaker === "candidate")) return { proposed: [], usage: null };
  const transcript = iv.turns.map((t, i) => `[${i}] ${t.speaker === "candidate" ? "Candidate" : "Interviewer"}: ${t.text}`).join("\n");
  const about = cv
    ? [
        cv.headline,
        ...cv.education,
        ...cv.experience.map((e) => `${e.role}, ${e.org}: ${e.detail}`),
        ...cv.projects.map((p) => `${p.name}: ${p.detail}`),
        cv.skills.join(", "),
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 4000)
    : "not given";
  const { data, usage } = await structured(
    iv.models.grader,
    CorrectionsSchema,
    correctionSystem(),
    `<role>${iv.job.title} at ${iv.job.company} · ${FIELDS[iv.job.field].label}</role>
<language>${profile.language}</language>
<cv>
${about}
</cv>
<job_ad>
${iv.jobAdText.slice(0, 3000)}
</job_ad>
<transcript>
${transcript}
</transcript>`,
  );
  return { proposed: data.corrections, usage };
}

// ---------- Report ----------

const FILLERS = /\b(um+|uh+|erm|like|you know|basically|actually|sort of|kind of)\b/gi;

export function deliveryMetrics(iv: Interview): Report["delivery"] {
  const cand = iv.turns.filter((t) => t.speaker === "candidate");
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
  const candWords = cand.reduce((s, t) => s + words(t.text), 0);
  const allWords = iv.turns.reduce((s, t) => s + words(t.text), 0) || 1;
  const timed = cand.filter((t) => t.durationMs && t.durationMs > 2000);
  const timedWords = timed.reduce((s, t) => s + words(t.text), 0);
  const minutes = timed.reduce((s, t) => s + (t.durationMs ?? 0), 0) / 60000;
  const fillers = cand.reduce((s, t) => s + (t.text.match(FILLERS)?.length ?? 0), 0);
  return {
    wordsPerMinute: minutes > 0.3 ? Math.round(timedWords / minutes) : null,
    fillersPerMinute: minutes > 0.3 ? Math.round((fillers / minutes) * 10) / 10 : null,
    talkShare: Math.round((candWords / allWords) * 100) / 100,
    averageAnswerWords: cand.length ? Math.round(candWords / cand.length) : 0,
  };
}

export async function writeReport(iv: Interview): Promise<{ report: Report; usage: Awaited<ReturnType<typeof structured>>["usage"] | null }> {
  const delivery = deliveryMetrics(iv);
  if (isOffline()) return { report: { ...standardize(mockReport(iv), iv.plan!.competencies), delivery }, usage: null };
  // Graded on the answers with the speech-recognition errors fixed; the grader's quotes get the same fixes.
  const transcript = iv.turns.map((t, i) => `[${i}] ${t.speaker === "candidate" ? "Candidate" : "Interviewer"}: ${t.corrected ?? t.text}`).join("\n");
  const evidence = iv.assessments
    .flatMap((a) => a.updates.map((u) => `${u.competency}=${u.level} "${correctQuote(u.quote, a.turnId, iv.corrections)}" (${u.note})`))
    .join("\n");
  const { data, usage } = await structured(
    iv.models.coach,
    ReportSchema,
    reportSystem(),
    `<role>${iv.job.title} at ${iv.job.company} · ${FIELDS[iv.job.field].label}</role>
<competencies>${JSON.stringify(iv.plan!.competencies)}</competencies>
<grader_notes>
${evidence || "none"}
</grader_notes>
<transcript>
${transcript}
</transcript>`,
  );
  // The same areas and scale every time; the readiness label follows the total.
  const standard = standardize(data, iv.plan!.competencies);
  return { report: { ...standard, focusNext: standard.focusNext.slice(0, 3), delivery }, usage };
}

// ---------- Community reports ----------

/** Deterministic first pass; the parser model removes names and other personal details. */
export function scrubPII(s: string) {
  return s
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone]")
    .replace(/https?:\/\/\S+/g, "[link]");
}

export async function processExperience(raw: string) {
  const scrub = scrubPII;
  if (isOffline()) return null;
  const { data } = await structured(
    "fr-parser",
    ExperienceSchema,
    "You turn a candidate's description of a real interview into a structured, anonymous report for other candidates. Remove all names of people, contact details and anything personal.",
    `<report>\n${scrub(raw).slice(0, 8000)}\n</report>`,
  );
  return data;
}

// ---------- Hiring committee ----------

export async function committeeDebrief(rounds: Interview[]) {
  const summary = rounds
    .map((r, i) => `Round ${i + 1} (${r.job.roundType}, ${r.plan?.stages.map((s) => s.label).join("/")}): readiness=${r.report?.readiness}. ${r.report?.summary}. Levels: ${r.report?.competencies.map((c) => `${c.label}=${c.level}`).join(", ")}`)
    .join("\n");
  if (isOffline()) {
    const levels = rounds.flatMap((r) => r.report?.competencies.map((c) => c.level) ?? []);
    const avg = levels.reduce((a, b) => a + b, 0) / Math.max(1, levels.length);
    return {
      decision: avg >= 2.2 ? ("advance" as const) : avg >= 1.4 ? ("borderline" as const) : ("not_yet" as const),
      summary: "This is a practice debrief across your rounds, not a real hiring decision.",
      reasons: rounds.map((r, i) => `Round ${i + 1}: ${r.report?.summary ?? "no report"}`),
      whatWouldChange: ["More specific examples with results", "Clearer trade-offs in technical answers"],
    };
  }
  const { data } = await structured(
    "fr-committee",
    CommitteeSchema,
    "You simulate a hiring committee reviewing a practice interview loop. Be fair and specific. This is practice feedback, not a real hiring decision.",
    `<rounds>\n${summary}\n</rounds>`,
  );
  return data;
}
