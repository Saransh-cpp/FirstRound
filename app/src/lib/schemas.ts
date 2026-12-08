import { z } from "zod";
import { ASSESS_SLOTS, FIELD_IDS, JOB_FAMILIES, LEVELS } from "./types";

// Structured-output schemas. Kept simple (no numeric bounds) so they work
// with structured outputs; values are clamped in code.

export const CvSchema = z.object({
  name: z.string().describe("First name only, or empty if not present"),
  headline: z.string().describe("One line, e.g. 'MSc Computer Science student, backend and ML projects'"),
  level: z.enum(LEVELS),
  education: z.array(z.string()),
  skills: z.array(z.string()),
  projects: z.array(z.object({ name: z.string(), detail: z.string() })),
  experience: z.array(z.object({ role: z.string(), org: z.string(), detail: z.string() })),
});

export const JobSchema = z.object({
  title: z.string(),
  company: z.string(),
  location: z.string(),
  level: z.enum(LEVELS),
  field: z.enum(FIELD_IDS),
  roundType: z.string().describe("Most likely first technical or main round, e.g. 'Technical', 'Case', 'Behavioural'"),
  summary: z.string().describe("Two sentences about the role"),
  requirements: z.array(z.string()).describe("Up to 8 key requirements"),
  keyterms: z.array(z.string()).describe("Up to 15 technical terms a speech recogniser should know"),
});

export const PersonaSchema = z.object({
  role: z.string().describe("Current job title"),
  team: z.string().describe("Current team or department, or empty"),
  headline: z.string().describe("LinkedIn-style headline, e.g. 'Senior Backend Engineer at Northwind Payments'"),
  seniority: z.string().describe("Years of experience as a band, e.g. '5–8 years'"),
  experience: z
    .array(z.object({ title: z.string(), org: z.string(), period: z.string(), detail: z.string() }))
    .describe("Professional roles, most recent first, as listed in the profile. detail: one short factual line or empty"),
  education: z.array(z.object({ school: z.string(), degree: z.string(), period: z.string() })),
  skills: z.array(z.string()).describe("Up to 8 professional skills from the profile"),
  languages: z.array(z.string()),
  about: z.string().describe("Two sentences summarising their professional background. No personal details."),
  focus: z.array(z.string()).describe("3 topics this person is likely to ask about, given their work"),
  voiceHint: z.enum(["female", "male"]),
});

export const PlanSchema = z.object({
  opening: z.string().describe("First spoken line: greeting with name and role, one sentence on the format, then asks for a short introduction. Does not announce being an AI."),
  competencies: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      description: z.string(),
      weight: z.number(),
      mustCover: z.boolean(),
    }),
  ),
  questions: z.array(
    z.object({
      stage: z.string(),
      competency: z.string(),
      text: z.string(),
      sourceId: z.string().describe("Id of the retrieved question it is based on, or 'new'"),
    }),
  ),
  cvHooks: z.array(z.string()).describe("2-4 specific things from the CV worth asking about"),
  companyContext: z.string(),
});

export const CorrectionsSchema = z.object({
  corrections: z.array(
    z.object({
      turn: z.number().describe("Index of the candidate's turn, as given in the transcript"),
      from: z.string().describe("The misheard word or words, copied exactly from that turn"),
      to: z.string().describe("What the candidate most likely said instead"),
    }),
  ),
});

export const AssessmentSchema = z.object({
  updates: z.array(
    z.object({
      competency: z.string(),
      level: z.number().describe("0 not shown, 1 developing, 2 solid, 3 strong"),
      quote: z.string().describe("Short exact quote from the answer"),
      note: z.string(),
    }),
  ),
  answerQuality: z.enum(["thin", "partial", "solid", "strong"]),
  nextMove: z.object({
    type: z.enum(["follow_up", "new_question", "advance_stage", "wrap_up"]),
    target: z.string().describe("Competency id to target next"),
    hint: z.string().describe("One sentence the interviewer can use to steer the next question"),
  }),
});

export const ReportSchema = z.object({
  readiness: z.enum(["building", "nearly", "ready"]),
  summary: z.string().describe("Two calm, specific sentences"),
  strengths: z.array(z.string()).describe("2-3 specific strengths with evidence"),
  focusNext: z.array(z.string()).describe("At most 3 specific, actionable focus areas"),
  competencies: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      level: z.number().describe("0 not shown yet, 1 developing, 2 solid, 3 strong"),
      evidence: z.array(z.object({ turnIndex: z.number(), quote: z.string() })),
      wentWell: z.string(),
      toImprove: z.string(),
      strongerAnswer: z.string().describe("A short example of a stronger answer in first person"),
      drillQuestion: z.string(),
    }),
  ),
  questions: z.array(z.object({ turnIndex: z.number(), question: z.string(), takeaway: z.string() })),
  nextSteps: z.array(z.string()).describe("3 concrete next steps"),
});

export const ExperienceSchema = z.object({
  company: z.string(),
  role: z.string(),
  roundType: z.string(),
  interviewerRole: z.string().describe("Role only, never a name"),
  questions: z.array(z.string()).describe("Questions asked, paraphrased, no personal data"),
  notes: z.string().describe("Useful notes for other candidates, no personal data"),
  publishable: z.boolean().describe("False if it is spam, abusive, or mostly personal data"),
});

export const CommitteeSchema = z.object({
  decision: z.enum(["advance", "borderline", "not_yet"]),
  summary: z.string(),
  reasons: z.array(z.string()),
  whatWouldChange: z.array(z.string()),
});

// ---------- The assessment ----------

export const AssessPlanSchema = z.object({
  family: z.enum(JOB_FAMILIES).describe("The job family of this ad"),
  opening: z
    .string()
    .describe("First spoken lines: greeting with your name and role, then one sentence on the format (three parts, about 25 minutes). Asks no question and does not announce being an AI."),
  items: z.array(
    z.object({
      slot: z.enum(ASSESS_SLOTS),
      theme: z.string().describe("For behav_1 to behav_3: the theme id. Empty for the other slots."),
      question: z.string().describe("The question as the interviewer says it: one to three short spoken sentences"),
      elements: z.array(
        z.object({
          text: z.string().describe("What a good answer must contain, specific to this job and this CV, as one short clause"),
          hint: z.string().describe("A pointed spoken question that names this element, for when it is still missing"),
        }),
      ),
    }),
  ),
});

export const AssessJudgeSchema = z.object({
  kind: z.enum(["answer", "aside", "unfinished"]).describe("aside: no answer at all, only a request to repeat, to clarify, or for a moment. unfinished: the latest turn breaks off in the middle of a sentence or thought"),
  covered: z.array(z.string()).describe("Ids of the expected elements the candidate has clearly said, in all their answers to this question so far"),
  probe: z.enum(["example", "reason", "outcome", "own_part", "reflection", "further", "more"]),
  aside: z.string().describe("Only for an aside: what the interviewer says back. Empty otherwise."),
});

const formRule = z.object({
  score: z.number().describe("0 not met, 1 partly, 2 mostly, 3 clearly met"),
  quote: z.string().describe("Short exact quote from the first answer that shows it, or empty"),
  why: z.string().describe("One sentence to the candidate, in the second person: what earned or cost the points"),
});

export const AssessGradeSchema = z.object({
  summary: z.string().describe("One calm, specific sentence to the candidate about this part of the interview"),
  items: z.array(
    z.object({
      item: z.string().describe("The item id, as given"),
      elements: z.array(
        z.object({
          id: z.string(),
          given: z.enum(["first", "after_follow_up", "after_hint", "never"]).describe("The first answer in which the candidate clearly said it"),
          quote: z.string().describe("Short exact quote from that answer, or empty for never"),
        }),
      ),
      answers: formRule,
      structure: formRule,
      specific: formRule,
      linked: formRule,
      consistent: formRule,
    }),
  ),
});
