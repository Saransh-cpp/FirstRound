import type { AreaTrend } from "./grade";

/**
 * A fixed library of exercises, two per first-round area: one to get the basics in place
 * (level 0–1) and one to stretch (level 2–3). Fixed on purpose, so the advice is as standard as the grade.
 */
export interface Exercise {
  area: string;
  title: string;
  steps: string[];
}

const LIBRARY: Record<string, { basics: Omit<Exercise, "area">; stretch: Omit<Exercise, "area"> }> = {
  ownership: {
    basics: {
      title: "The “I” story",
      steps: [
        "Pick one project where something went wrong.",
        "Say aloud what you personally decided and did. Use “I”, not “we”.",
        "End with the result and one thing you would do differently.",
      ],
    },
    stretch: {
      title: "Own a mistake in 60 seconds",
      steps: [
        "Choose a mistake that was yours.",
        "Say what happened, what you did about it, and what you changed afterwards.",
        "Keep it under a minute, without excuses.",
      ],
    },
  },
  collaboration: {
    basics: {
      title: "The disagreement story",
      steps: [
        "Recall one disagreement in a team.",
        "Say what the other person wanted and why it made sense to them.",
        "End with what you did and how it turned out.",
      ],
    },
    stretch: {
      title: "Explain it to another role",
      steps: [
        "Take one technical decision from a project.",
        "Explain it aloud as you would to someone in sales or design.",
        "Add what you asked them, not only what you told them.",
      ],
    },
  },
  motivation: {
    basics: {
      title: "Why this role, in three sentences",
      steps: [
        "Read the job ad again and pick two things only this role offers.",
        "Link each one to something you have done.",
        "Say it aloud in three sentences, without the word “passionate”.",
      ],
    },
    stretch: {
      title: "Your question for them",
      steps: [
        "Find one fact about the team or the product.",
        "Turn it into a question you really want answered.",
        "Practise asking it, and one follow-up.",
      ],
    },
  },
  communication: {
    basics: {
      title: "60-second answers",
      steps: [
        "Pick one project from your CV.",
        "Say the situation, what you did and the result aloud in under a minute.",
        "Repeat with a second project.",
      ],
    },
    stretch: {
      title: "Answer first",
      steps: [
        "Take a question you answered at length.",
        "Give the answer in one sentence first, then the example.",
        "Stop when the example ends. Don't add a second ending.",
      ],
    },
  },
};

/** For an area outside the library (older interviews): practise the question the report suggests. */
function fromQuestion(area: string, question?: string): Exercise {
  return {
    area,
    title: "One question, three times",
    steps: [
      question ? `Answer this aloud: “${question}”` : "Take the question you found hardest.",
      "Answer again in half the time, keeping the example.",
      "Answer a third time, starting with the result.",
    ],
  };
}

export function exerciseFor(area: string, level: number, question?: string): Exercise {
  const entry = LIBRARY[area];
  if (!entry) return fromQuestion(area, question);
  return { area, ...(level <= 1 ? entry.basics : entry.stretch) };
}

/**
 * Which areas to work on, at most `count`: the lowest level first; at the same level, the one that dropped most.
 * An area already at the top level is only suggested when it dropped.
 */
export function pickAreas(trends: AreaTrend[], count = 2): AreaTrend[] {
  return trends
    .filter((t) => t.level < 3 || (t.delta ?? 0) < 0)
    .sort((a, b) => a.level - b.level || (a.delta ?? 0) - (b.delta ?? 0))
    .slice(0, count);
}

/** Why an area was picked, for the tag on its exercise card. */
export function pickReason(t: AreaTrend, trends: AreaTrend[]) {
  if ((t.delta ?? 0) < 0) return "dropped";
  return t.level === Math.min(...trends.map((x) => x.level)) ? "lowest area" : "next to improve";
}
