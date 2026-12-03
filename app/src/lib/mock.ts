/**
 * Offline demo mode: deterministic stand-ins for every Firstround model,
 * used when no Claude key is configured. Clearly labelled in the UI.
 */
import type {
  Assessment,
  Company,
  Competency,
  FieldId,
  Interview,
  Job,
  Level,
  ParsedCV,
  Persona,
  PlannedQuestion,
  QuestionItem,
  Report,
  Stage,
} from "./types";
import { FIELDS } from "./fields";
import { COMPANIES, roundPhrase } from "./companies";

const SKILLS = [
  "Python", "Java", "C++", "C#", "Go", "Rust", "JavaScript", "TypeScript", "React", "Node.js", "SQL", "PostgreSQL",
  "MongoDB", "Docker", "Kubernetes", "AWS", "GCP", "Azure", "Git", "Linux", "PyTorch", "TensorFlow", "scikit-learn",
  "pandas", "Spark", "Excel", "MATLAB", "Simulink", "ROS", "Embedded C", "FPGA", "VHDL", "Tableau", "Figma",
  "Kotlin", "Swift", "GraphQL", "REST", "Kafka", "Redis", "LLM", "NLP", "Computer vision", "Statistics", "Valuation",
];

function hasSkill(text: string, skill: string) {
  const esc = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, "i").test(text);
}

function lines(text: string) {
  return text.split(/\n+/).map((l) => l.replace(/^[\s•\-*·]+/, "").trim()).filter(Boolean);
}

export function mockParseCv(text: string): ParsedCV {
  const ls = lines(text);
  const first = ls[0] ?? "";
  const name = /^[A-ZÀ-Ý][a-zà-ÿ]+(\s[A-ZÀ-Ý][a-zà-ÿ]+){0,2}$/.test(first) ? first.split(" ")[0] : "";
  const skills = SKILLS.filter((s) => hasSkill(text, s)).slice(0, 14);
  const education = ls.filter((l) => /(msc|bsc|master|bachelor|phd|epfl|eth|universit|school)/i.test(l)).slice(0, 3);
  const projects = ls
    .filter((l) => /(project|built|developed|designed|implemented)/i.test(l))
    .slice(0, 3)
    .map((l) => {
      const body = l.replace(/^project\s*:\s*/i, "");
      return { name: body.split(/,| – | - | in (?=[A-Z])/)[0].slice(0, 70), detail: body.slice(0, 160) };
    });
  const experience = ls
    .filter((l) => /(intern|engineer|assistant|analyst|developer|researcher)/i.test(l) && !/project/i.test(l))
    .slice(0, 3)
    .map((l) => ({ role: l.split(/[,|–-]/)[0].slice(0, 60), org: "", detail: l.slice(0, 160) }));
  const level: Level = /(student|msc|bsc|master|bachelor)/i.test(text) ? "intern" : "new_grad";
  const headline = education[0]
    ? `${education[0].slice(0, 70)}${skills.length ? ` · ${skills.slice(0, 3).join(", ")}` : ""}`
    : skills.length
      ? `Background in ${skills.slice(0, 3).join(", ")}`
      : "Candidate";
  return { name, headline, level, education, skills, projects, experience };
}

const FIELD_WORDS: Record<FieldId, string[]> = {
  swe: ["software", "backend", "frontend", "developer", "api", "full-stack", "full stack", "java", "typescript", "react", "microservice", "cloud"],
  data: ["data scien", "data analy", "machine learning", " ml ", "statistics", "sql", "analytics", "model", "pytorch"],
  consulting: ["consult", "strategy", "client", "case", "engagement"],
  finance: ["m&a", "investment bank", "valuation", "finance", "accounting", "equity research", "superday"],
  product: ["product manager", "product management", "roadmap", "product owner"],
  hardware: ["embedded", "hardware", "electronic", "pcb", "firmware", "robot", "fpga", "control systems"],
  research: ["phd", "doctoral", "research assistant", "publication", "postdoc"],
  quant: ["quantitative trad", "quant ", "trader", "market-making", "market making", "probability", "options theory"],
  behavioural: [],
};
const CITIES = ["Zurich", "Zürich", "Geneva", "Lausanne", "Basel", "Bern", "Lugano", "Zug", "Neuchâtel", "Fribourg", "Berlin", "London", "Paris", "Munich", "Remote"];

export function mockAnalyzeJob(text: string): Job {
  const lower = ` ${text.toLowerCase()} `;
  let field: FieldId = "swe";
  let best = 0;
  for (const f of Object.keys(FIELD_WORDS) as FieldId[]) {
    const score = FIELD_WORDS[f].reduce((s, w) => s + (lower.split(w).length - 1), 0);
    if (score > best) {
      best = score;
      field = f;
    }
  }
  const ls = lines(text);
  const company = COMPANIES.find((c) => lower.includes(c.name.toLowerCase()) || lower.includes(c.slug));
  const atMatch = text.match(/\bat\s+([A-Z][\w&.\- ]{2,40})/);
  const location = CITIES.find((c) => lower.includes(c.toLowerCase())) ?? company?.location ?? "";
  const level: Level = /intern/i.test(text) ? "intern" : /(graduate|junior|entry)/i.test(text) ? "new_grad" : /senior|lead/i.test(text) ? "senior" : "junior";
  const requirements = ls
    .filter((l) => /(experience|knowledge|familiar|skills|ability|degree|proficien)/i.test(l))
    .slice(0, 6)
    .map((l) => l.slice(0, 140));
  const keyterms = SKILLS.filter((s) => hasSkill(text, s)).slice(0, 12);
  return {
    title: (ls[0] ?? "Role").slice(0, 80),
    company: company?.name ?? atMatch?.[1]?.trim() ?? "the company",
    companySlug: company?.slug,
    location,
    level,
    field,
    roundType: FIELDS[field].roundTypes[0],
    summary: ls.slice(1, 3).join(" ").slice(0, 280) || `A ${FIELDS[field].label.toLowerCase()} role.`,
    requirements,
    keyterms,
  };
}

export function mockPersonaFromText(text: string, job: Job): Omit<Persona, "id" | "displayName" | "createdAt" | "kind" | "basedOn"> {
  const roleMatch = text.match(/((Senior|Staff|Lead|Principal|Junior)?\s?[A-Z][a-z]+(\s[A-Z][a-z]+)?\s(Engineer|Manager|Scientist|Consultant|Associate|Partner|Recruiter|Analyst|Director))/);
  const years = text.match(/(\d{1,2})\+?\s*years/i);
  const pack = FIELDS[job.field];
  const role = roleMatch?.[0]?.trim() ?? (job.field === "consulting" ? "Consultant" : "Engineer");
  // Offline heuristics: "Title at Company (2019 – 2022)" or "Title, Company, 2019 – 2022" lines; school lines.
  const ls = lines(text);
  const period = (l: string) => l.match(/((19|20)\d{2})\s*[-–]\s*((19|20)\d{2}|present|today)/i)?.[0]?.replace(/\s*[-–]\s*/, " – ") ?? "";
  const experience = ls
    .filter((l) => /(engineer|manager|scientist|consultant|associate|analyst|developer|lead|intern|director|recruiter)/i.test(l) && !/(university|school|epfl|eth\b|msc|bsc|phd)/i.test(l))
    .slice(0, 4)
    .map((l) => {
      const m = l.match(/^(.+?)\s+(?:at|@|,)\s+([^,(]+)/i);
      return { title: (m?.[1] ?? l).trim().slice(0, 60), org: (m?.[2] ?? "").trim().slice(0, 50), period: period(l), detail: "" };
    });
  const education = ls
    .filter((l) => /(university|school|epfl|eth\b|institute|college|msc|bsc|phd|master|bachelor)/i.test(l))
    .slice(0, 3)
    .map((l) => {
      const m = l.match(/^(.+?)\s*(?:,|–|-|at)\s*(.+)$/);
      return { school: (m?.[2] ?? l).replace(period(l), "").trim().slice(0, 60), degree: (m?.[1] ?? "").trim().slice(0, 60), period: period(l) };
    });
  return {
    role,
    headline: `${role}${experience[0]?.org ? ` at ${experience[0].org}` : ` at ${job.company}`}`,
    experience: experience.length ? experience : [{ title: role, org: job.company, period: "", detail: "" }],
    education,
    skills: SKILLS.filter((s) => hasSkill(text, s)).slice(0, 8),
    languages: ["English", "French", "German", "Italian"].filter((x) => new RegExp(`\\b${x}\\b`, "i").test(text)),
    team: pack.label,
    seniority: years ? `${years[1]}+ years` : "Experienced",
    location: job.location,
    companySlug: job.companySlug,
    fields: [job.field],
    style: ["Professional", "Curious", "Fair"],
    focus: pack.competencies.slice(0, 3).map((c) => c.label),
    impressedBy: ["Specific examples", "Clear reasoning", "Good questions"],
    about: `${role}. Likely to ask about ${pack.competencies
      .slice(0, 2)
      .map((c) => c.label.toLowerCase())
      .join(" and ")}.`,
    voiceHint: /\b(she|her)\b/i.test(text) ? "female" : "male",
  };
}

const STAGE_COMPS: Record<string, string[]> = {
  background: ["project_depth"],
  work: ["research_depth"],
  fit: ["fit"],
  motivation: ["motivation"],
  technical: ["problem_solving", "system_design", "testing", "sql_data", "statistics", "modelling", "accounting", "valuation", "fundamentals", "design", "debugging", "probability", "quant"],
  requirements: ["system_design", "modelling", "design"],
  tradeoffs: ["system_design", "modelling", "design"],
  game: ["decisions"],
  case: ["structuring", "quant", "insight"],
  synthesis: ["synthesis"],
  product: ["product_sense", "prioritisation"],
  metrics: ["metrics"],
  methods: ["methods"],
  vision: ["vision"],
  markets: ["markets"],
  behavioural: ["ownership", "collaboration"],
  stories: ["ownership", "collaboration", "communication"],
  drill: [],
};

const STAGE_DEFAULT_Q: Record<string, string> = {
  background: "Pick one project from your CV. What was the hardest decision you made in it?",
  work: "Tell me about your main research project. What question were you trying to answer?",
  fit: "Tell me about a time you had a real impact on a team or project.",
  motivation: "Why this role, and why this company?",
  behavioural: "Tell me about a time something went wrong on a project you were responsible for.",
  stories: "Describe a disagreement with a teammate and how you handled it.",
  questions: "We're nearly at the end. What questions do you have for me?",
  requirements: "Here's the problem for today: design a small service that lets people book and cancel appointments. What would you like to clarify first?",
  tradeoffs: "If usage grew ten times, what would break first, and how would you notice?",
  game: "Let's play a quick game. I roll a fair die and pay you the number shown, in francs. Make me a two-sided market on this game.",
};

export function mockPlanQuestions(stages: Stage[], competencies: Competency[], retrieved: QuestionItem[], drill?: string): PlannedQuestion[] {
  const out: PlannedQuestion[] = [];
  const used = new Set<string>();
  for (const st of stages) {
    if (st.id === "intro") continue;
    const comps = st.id === "drill" ? [drill ?? ""] : STAGE_COMPS[st.id] ?? [];
    const pick = retrieved.filter((q) => comps.includes(q.competency) && !used.has(q.id)).slice(0, Math.max(1, Math.min(2, st.turns)));
    for (const q of pick) {
      used.add(q.id);
      out.push({ stage: st.id, competency: q.competency, text: q.text, sourceId: q.id });
    }
    if (!pick.length) {
      const text = STAGE_DEFAULT_Q[st.id];
      const comp = comps.find((c) => competencies.some((k) => k.id === c)) ?? competencies[0]?.id ?? "communication";
      if (text) out.push({ stage: st.id, competency: comp, text, sourceId: "new" });
      else if (st.id === "drill") {
        const r = retrieved.find((q) => q.competency === drill) ?? retrieved[0];
        if (r) out.push({ stage: "drill", competency: r.competency, text: r.text, sourceId: r.id });
      }
    }
  }
  return out;
}

export function mockOpening(iv: Interview, persona: Persona, company?: Company) {
  const who =
    persona.kind === "verified"
      ? `I'm the AI twin of ${persona.displayName}, ${persona.role} at ${company?.name ?? iv.job.company}`
      : persona.kind === "role_based"
        ? `I'm ${persona.displayName}, an AI interviewer modelled on ${/^[aeiou]/i.test(persona.role) ? "an" : "a"} ${persona.role.toLowerCase()} at ${company?.name ?? iv.job.company}`
        : `I'm ${persona.displayName}, your AI interviewer today`;
  if (iv.drillCompetency) {
    return `Hi, ${who}. This is a short practice round, just a few questions. Take your time with each one. Ready when you are, shall we start?`;
  }
  const middle = (iv.plan?.stages ?? []).filter((s) => s.id !== "intro" && s.id !== "questions").map((s) => s.label.toLowerCase());
  const timing = iv.timed
    ? `We have ${iv.durationMin} minutes.`
    : "There's no time limit, and you can pause whenever you need.";
  const round = iv.round ? ` This is the ${roundPhrase(iv.round.label)} for the ${iv.job.title} role.` : "";
  return `Hi, ${who}.${round} We'll talk about ${middle.join(", then ")}, and you'll have time for questions at the end. ${timing} To start, could you briefly introduce yourself?`;
}

const ACKS = ["Thanks.", "Okay, thank you.", "That makes sense.", "Thanks for walking me through that.", "Okay."];
const FOLLOW: Record<string, string> = {
  testing: "How would you test that, and which cases worry you most?",
  system_design: "What would break first if usage grew ten times?",
  problem_solving: "What is the time and space complexity of that approach?",
  project_depth: "What would you do differently if you started that project today?",
  ownership: "What was your part in that, specifically?",
  collaboration: "How did the other person see it, and what did you do next?",
  statistics: "How confident would you be in that result, and why?",
  modelling: "What baseline would you compare against?",
  structuring: "Which branch of that structure would you look at first, and why?",
  quant: "Can you sanity-check that number another way?",
  default: "Could you give me a concrete example, and what the result was?",
};

export function mockInterviewerReply(iv: Interview, answer: string, last?: Assessment): { text: string; competency?: string } {
  const plan = iv.plan!;
  const stage = plan.stages[Math.min(iv.stageIndex, plan.stages.length - 1)];
  const ack = ACKS[iv.turns.length % ACKS.length];
  const wantsTime = /\b(moment|think about|give me a (sec|second))\b/i.test(answer);
  if (wantsTime) return { text: "Of course, take your time." };
  if (iv.stageIndex >= plan.stages.length) {
    const asked = answer.includes("?") ? "That's a good question, and a great one to ask in the real interview too. " : "";
    return { text: `${asked}Thank you, that's all from my side. Your feedback will be ready in a minute. Goodbye, and good luck.` };
  }
  const tip =
    iv.mode === "coach" && last && last.answerQuality === "thin"
      ? " One tip: try to name a specific situation and what you did yourself."
      : "";
  const asked = new Set(iv.turns.filter((t) => t.speaker === "interviewer").map((t) => t.text));
  const alreadyAsked = (q: string) => [...asked].some((a) => a.includes(q));
  if (last?.nextMove.type === "follow_up" && iv.stageTurns > 0) {
    const f = FOLLOW[last.nextMove.target] ?? FOLLOW.default;
    if (!alreadyAsked(f)) return { text: `${ack}${tip} ${f}`, competency: last.nextMove.target };
  }
  const next = plan.questions.find((q) => q.stage === stage.id && ![...asked].some((a) => a.includes(q.text)));
  if (stage.id === "questions") {
    if (iv.stageTurns === 0 && ![...asked].some((a) => a.includes("questions do you have"))) {
      return { text: `${ack} We're nearly at the end. What questions do you have for me?` };
    }
    return { text: "That's a good question to ask in the real interview too. The team can tell you much more about it there." };
  }
  if (next) return { text: `${ack}${tip} ${next.text}`, competency: next.competency };
  // No planned question left in this stage: probe a stage competency that hasn't been shown well yet.
  const askedTexts = [...asked].join(" ");
  const stageComps = (STAGE_COMPS[stage.id] ?? []).filter((c) => plan.competencies.some((k) => k.id === c));
  const target =
    stageComps.find((c) => (iv.coverage[c]?.level ?? -1) < 2 && FOLLOW[c] && !askedTexts.includes(FOLLOW[c])) ??
    stageComps.find((c) => FOLLOW[c] && !askedTexts.includes(FOLLOW[c]));
  const f = target ? FOLLOW[target] : FOLLOW.default;
  return { text: `${ack}${tip} ${f}`, competency: target };
}

const SIGNALS: Record<string, RegExp> = {
  testing: /\btest|unit|integration|edge case|regression|assert/i,
  system_design: /cache|api|scal|design|database|idempot|architect|queue|retry|consisten/i,
  problem_solving: /complexity|algorithm|o\(n|data structure|approach|hash|sort|binary/i,
  project_depth: /project|i built|i implemented|i decided|we built|trade-?off/i,
  ownership: /i took|responsib|owned|i proposed|i led|i decided|my part/i,
  collaboration: /team|teammate|disagree|together|colleague|stakeholder/i,
  statistics: /p-?value|significan|confidence|sample|bias|variance/i,
  modelling: /model|baseline|overfit|feature|validation|accuracy|recall/i,
  sql_data: /sql|join|query|group by|null|clean/i,
  structuring: /framework|structure|branch|bucket|revenue|cost/i,
  quant: /\d+\s*(%|percent|million|thousand|chf|k\b)/i,
  motivation: /because i|interested|excited|why|mission/i,
};

export function mockAssess(iv: Interview, answer: string, competency?: string): Omit<Assessment, "turnId" | "at"> {
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  const specific = /(\d|because|for example|for instance|i decided|i built|i measured|we measured|result)/i.test(answer);
  let level = words < 10 ? 0 : words < 25 ? 1 : 2;
  if (specific && words >= 25) level = 3;
  const quality = level === 0 ? "thin" : level === 1 ? "partial" : level === 2 ? "solid" : "strong";
  const plan = iv.plan!;
  const comp = competency ?? plan.competencies[0].id;
  const quote = answer.split(/(?<=[.!?])\s+/)[0]?.slice(0, 140) ?? "";
  const covered = new Set(Object.entries(iv.coverage).filter(([, v]) => v.level >= 2).map(([k]) => k));
  const missing = plan.competencies.find((c) => c.mustCover && !covered.has(c.id) && c.id !== comp);
  const followUp = level <= 1 && words >= 3;
  const known = new Set(plan.competencies.map((c) => c.id));
  // Only count the asked competency when we actually know it; otherwise rely on what the answer shows.
  const touched = new Set<string>(competency && known.has(competency) ? [competency] : []);
  for (const [id, re] of Object.entries(SIGNALS)) if (known.has(id) && re.test(answer)) touched.add(id);
  const note = specific ? "Concrete detail given." : "Could be more specific.";
  const sentences = answer.split(/(?<=[.!?])\s+/);
  const quoteFor = (c: string) => (SIGNALS[c] ? sentences.find((x) => SIGNALS[c].test(x)) : undefined)?.slice(0, 140) ?? quote;
  const updates = words >= 3 ? [...touched].map((c) => ({ competency: c, level, quote: quoteFor(c), note })) : [];
  if (words >= 25 && known.has("communication")) updates.push({ competency: "communication", level: Math.min(level, 2), quote, note: "Clear structure." });
  const weakest = updates.find((u) => u.level <= 1)?.competency ?? comp;
  return {
    updates,
    answerQuality: quality,
    nextMove: followUp
      ? { type: "follow_up", target: weakest, hint: "Ask for a concrete example and the result." }
      : missing
        ? { type: "new_question", target: missing.id, hint: `Move to ${missing.label.toLowerCase()}.` }
        : { type: "advance_stage", target: comp, hint: "Move on." },
  };
}

export function mockReport(iv: Interview): Omit<Report, "delivery"> {
  const plan = iv.plan!;
  const candidateTurns = iv.turns.map((t, i) => ({ t, i })).filter((x) => x.t.speaker === "candidate");
  const comps = plan.competencies.map((c) => {
    const cov = iv.coverage[c.id];
    const level = cov?.level ?? 0;
    const evidence = (cov?.quotes ?? []).slice(0, 2).map((q) => ({
      turnIndex: candidateTurns.find((x) => x.t.text.includes(q.slice(0, 30)))?.i ?? 0,
      quote: q,
    }));
    return {
      id: c.id,
      label: c.label,
      level,
      evidence,
      wentWell: level >= 2 ? "You gave a clear, specific answer here." : level === 1 ? "You touched on this." : "This didn't come up yet.",
      toImprove:
        level >= 2 ? "Add one number or result to make it even more concrete." : "Use one specific situation: what you did, how, and what happened.",
      strongerAnswer:
        level >= 2
          ? "Keep the same structure, and close with the measurable result."
          : `In my last project I was responsible for one part of it. I ${c.id === "testing" ? "wrote unit tests for the edge cases and added one integration test that ran on every change" : "made a specific decision, explained the trade-off to the team, and checked the result afterwards"}.`,
      drillQuestion: plan.questions.find((q) => q.competency === c.id)?.text ?? `Tell me about your experience with ${c.label.toLowerCase()}.`,
    };
  });
  const strong = comps.filter((c) => c.level >= 2).map((c) => `${c.label}: you gave a concrete answer.`);
  const weak = comps.filter((c) => c.level <= 1 && plan.competencies.find((p) => p.id === c.id)?.mustCover).slice(0, 3);
  const avg = comps.reduce((s, c) => s + c.level, 0) / Math.max(1, comps.length);
  return {
    readiness: avg >= 2.2 ? "ready" : avg >= 1.4 ? "nearly" : "building",
    summary: `You completed a ${FIELDS[iv.job.field].label.toLowerCase()} interview for ${iv.job.title}. ${
      strong.length ? "Some answers were clear and specific." : "Most answers can become more specific with practice."
    }`,
    strengths: strong.length ? strong.slice(0, 3) : ["You completed the full interview and stayed engaged throughout."],
    focusNext: weak.length ? weak.map((c) => `${c.label}: use one specific example with a result.`) : ["Keep practising with a more challenging interviewer."],
    competencies: comps,
    questions: iv.turns
      .map((t, i) => ({ t, i }))
      .filter((x) => x.t.speaker === "interviewer" && x.t.text.includes("?"))
      .slice(0, 8)
      .map((x) => ({ turnIndex: x.i, question: x.t.text, takeaway: "Answer with a situation, your action, and the result." })),
    nextSteps: [
      "Retry one question from your focus areas.",
      "Write down two stories you can reuse: one about ownership, one about teamwork.",
      "Do one more interview this week.",
    ],
  };
}
