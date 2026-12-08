import { isOffline, structured, type Usage } from "./claude";
import { companyFor } from "./companies";
import { AssessGradeSchema, AssessJudgeSchema, AssessPlanSchema } from "./schemas";
import { assessGraderSystem, assessJudgeInput, assessJudgeSystem, assessPlannerInput, assessPlannerSystem, cvSummary } from "./prompts";
import { answersOf, BEHAVIOURAL_ELEMENTS, FAMILIES, GENERIC_FOLLOW_UP, PARTS, PROBES, scoreAssessment, scoreItem, SLOTS, THEMES, type GradedItem } from "./assess";
import { ASSESS_SLOTS, type AssessItem, type AssessResult, type AssessSlot, type AssessState, type Interview, type JobFamily, type Persona, type Profile } from "./types";

/** The model calls of the assessment: the plan before it, the check after each answer, the grading after it. */

const addUsage = (a: Usage | null, b: Usage | null): Usage | null =>
  a && b ? { inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens, usd: a.usd + b.usd } : (a ?? b);

// ---------- The plan ----------

const hintFor = (element: string) => `Can you say something about this: ${element.charAt(0).toLowerCase()}${element.slice(1)}?`;

/** The item for a slot when the planner left it out, so there are always ten. */
function standardItem(slot: AssessSlot, family: JobFamily, job: Interview["job"], theme?: string): Pick<AssessItem, "label" | "question" | "elements"> {
  const withIds = (texts: string[]) => texts.map((text, i) => ({ id: `${slot}.${i + 1}`, text, hint: hintFor(text) }));
  if (SLOTS[slot].part === 3) {
    const t = THEMES[theme ?? ""] ?? Object.values(THEMES)[Number(slot.slice(-1)) - 1];
    return { label: t.label, question: `Tell me about ${t.ask}.`, elements: withIds([...BEHAVIOURAL_ELEMENTS, t.extra]) };
  }
  const questions: Partial<Record<AssessSlot, string>> = {
    story: "To start, walk me through your background and what brings you to this role.",
    why_job: `Why do you want to work as ${job.title}?`,
    why_company: `Why ${job.company}, and not another company?`,
    why_industry: "What do you find interesting about this industry right now?",
    approach: `Take one of the main tasks of this role. How would you tackle it in your first weeks?`,
    project: "Pick the project on your CV that is closest to this role. What was the hardest technical part?",
    exercise:
      family === "business"
        ? "Estimate how many cups of coffee are sold in Lausanne on a normal weekday. Talk me through how you get there."
        : "You have five tasks, two days and half the budget you asked for: a client deadline, a bug that affects a few users, a report for your manager, onboarding a new colleague, and a tool upgrade. How do you decide what to do?",
  };
  const extra = slot === "exercise" ? FAMILIES[family].extra : [];
  return { label: SLOTS[slot].label, question: questions[slot]!, elements: withIds([...SLOTS[slot].elements, ...extra]) };
}

export async function generateAssessPlan(iv: Interview, persona: Persona, profile: Profile): Promise<{ opening: string; state: AssessState; usage: Usage | null }> {
  const first = profile.name.split(" ")[0] || profile.cv?.name || "";
  let family: JobFamily = "operations";
  let opening = `Hello${first ? ` ${first}` : ""}, I'm ${persona.displayName}, ${persona.role}. This is an assessment in three parts, about 25 minutes: your motivation, a technical part with a short exercise, and a few past situations.`;
  let written: { slot: AssessSlot; theme: string; question: string; elements: { text: string; hint: string }[] }[] = [];
  let usage: Usage | null = null;

  if (isOffline()) {
    const field = iv.job.roleField ?? iv.job.field;
    family = field === "swe" || field === "data" ? "software" : field === "consulting" || field === "product" ? "business" : field === "research" || field === "hardware" ? "research" : "operations";
  } else {
    const out = await structured("fr-planner", AssessPlanSchema, assessPlannerSystem(), assessPlannerInput(iv, persona, profile, companyFor(iv.job.companySlug)));
    family = out.data.family;
    opening = out.data.opening.trim() || opening;
    written = out.data.items;
    usage = out.usage;
  }

  const themesUsed = new Set<string>();
  const items = ASSESS_SLOTS.map((slot): AssessItem => {
    const def = SLOTS[slot];
    const w = written.find((x) => x.slot === slot);
    let theme = def.part === 3 && w && THEMES[w.theme] && !themesUsed.has(w.theme) ? w.theme : undefined;
    if (def.part === 3 && !theme) theme = Object.keys(THEMES).find((t) => !themesUsed.has(t));
    if (theme) themesUsed.add(theme);
    const std = standardItem(slot, family, iv.job, theme);
    const elements = (w?.elements ?? [])
      .filter((e) => e.text.trim())
      .slice(0, 7)
      .map((e, i) => ({ id: `${slot}.${i + 1}`, text: e.text.trim(), hint: e.hint.trim() || hintFor(e.text.trim()) }));
    // A written item is used when it is complete; otherwise the standard one for its slot.
    const ok = !!w?.question.trim() && elements.length >= 2;
    return {
      id: slot,
      slot,
      part: def.part,
      kind: def.kind,
      label: theme ? THEMES[theme].label : def.label,
      question: ok ? w!.question.trim() : std.question,
      elements: ok ? elements : std.elements,
    };
  });

  return { opening, state: { family, items, itemIndex: 0, step: 0, asides: 0, live: {} }, usage };
}

// ---------- The check after each answer ----------

/** What was said on one item so far, for the live check. */
function exchangeOf(iv: Interview, itemId: string) {
  return iv.turns
    .filter((t) => t.item === itemId)
    .map((t) => `${t.speaker === "candidate" ? "Candidate" : "Interviewer"}: ${t.text}`)
    .join("\n");
}

const ASIDE = /\b(repeat|say (that|it) again|didn'?t (hear|catch|understand)|what do you mean|one (moment|second|sec)|give me a (moment|second|sec)|let me think)\b/i;

export interface Judged {
  kind: "answer" | "aside" | "unfinished";
  covered: string[];
  followUp: string;
  aside: string;
}

export async function judgeAnswer(iv: Interview, item: AssessItem): Promise<{ judged: Judged; usage: Usage | null }> {
  const answers = answersOf(iv, item.id);
  if (isOffline()) {
    // A stand-in with no model: more words cover more elements.
    const latest = iv.turns[iv.turns.length - 1]?.text ?? "";
    const words = answers.reduce((n, t) => n + t.text.split(/\s+/).filter(Boolean).length, 0);
    if (ASIDE.test(latest) && latest.split(/\s+/).length < 12) return { judged: { kind: "aside", covered: iv.assess?.live[item.id] ?? [], followUp: "", aside: "Of course, take your time." }, usage: null };
    return { judged: { kind: "answer", covered: item.elements.slice(0, Math.floor(words / 12)).map((e) => e.id), followUp: GENERIC_FOLLOW_UP, aside: "" }, usage: null };
  }
  const { data, usage } = await structured("fr-judge", AssessJudgeSchema, assessJudgeSystem(), assessJudgeInput(item, exchangeOf(iv, item.id)));
  const ids = new Set(item.elements.map((e) => e.id));
  return {
    judged: { kind: data.kind, covered: [...new Set(data.covered.filter((id) => ids.has(id)))], followUp: PROBES[data.probe].say, aside: data.aside.trim() },
    usage,
  };
}

// ---------- The grading afterwards ----------

const GIVEN = { first: 0, after_follow_up: 1, after_hint: 2, never: -1 } as const;

function itemBlock(iv: Interview, item: AssessItem) {
  const said = iv.turns
    .filter((t) => t.item === item.id)
    .map((t) => {
      if (t.speaker === "interviewer") return `${t.aside ? "Interviewer (aside)" : t.rung === 1 ? "Interviewer (open follow-up)" : t.rung === 2 ? "Interviewer (pointed hint)" : "Interviewer (question)"}: ${t.text}`;
      const which = t.aside ? "Candidate (aside, not an answer)" : t.rung === 1 ? "Candidate (answer after the follow-up)" : t.rung === 2 ? "Candidate (answer after the hint)" : "Candidate (first answer)";
      return `${which}: ${t.corrected ?? t.text}`;
    })
    .join("\n");
  return `<item id="${item.id}" kind="${item.kind}">
<expected_elements>
${item.elements.map((e) => `${e.id}: ${e.text}`).join("\n")}
</expected_elements>
${said}
</item>`;
}

/** Grades the finished assessment. One call per part, side by side, on the corrected answers. */
export async function gradeAssessment(iv: Interview, profile: Profile): Promise<{ result: AssessResult; usage: Usage | null }> {
  const state = iv.assess!;
  // Only items the candidate answered are graded.
  const answered = state.items.filter((item) => answersOf(iv, item.id).length > 0);
  const summaries: Partial<Record<1 | 2 | 3, string>> = {};
  let usage: Usage | null = null;
  let graded: GradedItem[] = [];

  if (isOffline()) {
    graded = answered.map((item) => {
      let words = 0;
      const upTo = answersOf(iv, item.id).map((t) => ({ rung: t.rung ?? 0, words: (words += t.text.split(/\s+/).filter(Boolean).length) }));
      const flat = { score: 2, quote: "", why: "Offline demo: this rating is a placeholder." };
      return {
        itemId: item.id,
        elements: item.elements.map((e, i) => ({ id: e.id, rung: upTo.find((u) => Math.floor(u.words / 12) > i)?.rung ?? -1, quote: "" })),
        form: { answers: flat, structure: flat, specific: flat, linked: flat, consistent: flat },
      };
    });
  } else {
    const transcript = iv.turns.map((t) => `${t.speaker === "candidate" ? "Candidate" : "Interviewer"}: ${t.corrected ?? t.text}`).join("\n");
    const context = `<role>${iv.job.title} at ${iv.job.company}</role>
<job_ad>
${iv.job.summary}
Requirements: ${iv.job.requirements.join("; ")}
</job_ad>
<cv>
${cvSummary(profile)}
</cv>`;
    const input = (items: AssessItem[]) => `${context}
<items>
${items.map((i) => itemBlock(iv, i)).join("\n")}
</items>
<transcript>
${transcript}
</transcript>`;
    // An item is graded when the grader returned it with every one of its elements.
    const complete = (item: AssessItem, g?: { elements: { id: string }[] }) => !!g && item.elements.every((e) => g.elements.some((x) => x.id === e.id));
    await Promise.all(
      PARTS.map(async ({ part }) => {
        let open = answered.filter((i) => i.part === part);
        // The grader sometimes leaves an item out. Ask again for what is missing: an ungraded answer must never count as zero.
        for (let attempt = 0; open.length && attempt < 3; attempt++) {
          const out = await structured("fr-assessor", AssessGradeSchema, assessGraderSystem(), input(open));
          usage = addUsage(usage, out.usage);
          if (attempt === 0) summaries[part] = out.data.summary.trim();
          for (const item of open) {
            const g = out.data.items.find((x) => x.item === item.id);
            if (!g || !complete(item, g)) continue;
            graded.push({
              itemId: item.id,
              elements: g.elements.map((e) => ({ id: e.id, rung: GIVEN[e.given], quote: e.quote.trim() })),
              form: { answers: g.answers, structure: g.structure, specific: g.specific, linked: g.linked, consistent: g.consistent },
            });
          }
          open = open.filter((item) => !graded.some((g) => g.itemId === item.id));
          if (open.length) console.warn(`assessment grading: part ${part} came back without ${open.map((i) => i.id).join(", ")} (attempt ${attempt + 1})`);
        }
        if (open.length) throw new Error(`The grader did not score ${open.map((i) => i.id).join(", ")}`);
      }),
    );
  }

  const results = answered.map((item) => scoreItem(item, graded.find((g) => g.itemId === item.id) ?? { itemId: item.id, elements: [], form: {} }, iv));
  return { result: scoreAssessment(state, results, summaries), usage };
}
