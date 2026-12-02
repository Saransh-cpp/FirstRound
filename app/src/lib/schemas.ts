import { z } from "zod";
import { FIELD_IDS, LEVELS } from "./types";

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
  role: z.string(),
  team: z.string(),
  seniority: z.string().describe("Experience band like '5–8 years', never exact dates"),
  focus: z.array(z.string()).describe("3 topics this interviewer is likely to go deep on"),
  style: z.array(z.string()).describe("3 short interview-style tags"),
  impressedBy: z.array(z.string()).describe("3 things that likely impress them"),
  about: z.string().describe("Two sentences about how they interview. No personal details."),
  voiceHint: z.enum(["female", "male"]),
});

export const PlanSchema = z.object({
  opening: z.string().describe("First spoken line: greeting, says you are an AI interviewer, one sentence on the format, then asks for a short introduction"),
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
