# Firstround app

Voice mock-interview prototype. Design: [../docs/firstround-prototype-design.md](../docs/firstround-prototype-design.md).

## Run it

```bash
cd app
npm install
cp .env.example .env.local      # optional: add ANTHROPIC_API_KEY
npm run dev                     # http://localhost:3000
```

**How the app reaches Claude** (first match wins; Settings → System shows which one is active):

1. `ANTHROPIC_API_KEY` is set → the **Anthropic API** (fastest; prompt caching and refusal fallbacks on).
2. No key, but the `claude` CLI is installed and logged in → **your Claude Code login**, one headless `claude -p` call per model call (no tools, no MCP servers, no session saved). This adds about a second per call for process start.
3. Neither → **offline demo mode**: deterministic stand-ins, so the whole flow stays clickable. The nav shows an "Offline demo" badge.

Force a mode with `FIRSTROUND_LLM=api|cli|offline`. The CLI mode runs on your personal Claude plan, so it's for running the prototype yourself and for demos. Use an API key when other people use the app (for example a pilot).

**Visitors and profiles.** Without a profile, the main screens (Home, Practice, Explore, Progress, Share an interview) are shown as a locked preview with a "Create profile" prompt; Pricing, Models and the recruiter and career-services pages stay public. Actions that change anything are refused by the server until a profile exists.

**Profile first.** A CV and a professional background (LinkedIn PDF via More → Save to PDF, pasted profile text, or a short summary) are required before any interview; the server refuses to create or start interviews without them.

**Home and goals.** Home is configurable (Customize): a weekly interview target, the areas you want to practise next, and which sections show. Goals such as "Get an internship at Jump" collect interviews (new ones via *Add an interview*, or past ones), and progress, readiness over time and current levels are computed from their reports.

**The interview room** looks like a video call: a pre-join screen ("Ready to join?") with your camera preview, then a call with the interviewer's camera off, your self-view (camera on or off, shown only to you, never recorded or sent), captions, and side panels for typing, notes or code, and the assessor view.

**Company guides and rounds.** Explore lists one guide per exact role (16 fictional companies, 19 roles, in `src/lib/companies.ts`) with a search bar and field filters. Each guide shows the role's whole hiring process. Practice asks which round to simulate, and each round gets its own interviewer, stage shape (recruiter call, system design, project deep-dive…) and focus. Online assessments and take-home exercises are listed so candidates know they're coming, but they can't be selected and the API refuses them: Firstround practises live interviews only. Jobs without a guide use the usual process for their field. *The whole process* (Pro) creates every interview round in order, then a committee debrief.

**Interviewer profiles** show a professional background like a LinkedIn page: current role, previous roles, education, skills and languages. "Who will interview you?" on the job step (or "Model my interviewer" later) builds this from a title, a few lines or a pasted public profile; contact details and anything personal are dropped, the display name is a pseudonym, and the pasted text isn't stored.

**Timed and untimed interviews.** Untimed interviews move by stage and can be paused. Timed interviews (10, 20 or 30 minutes) show a countdown, can't be paused, and the interviewer closes when time is up. Joining the room uses nothing; an interview is used from the plan only when the candidate presses Start, after a clear warning and a confirmation for timed ones.

**Voice.** By default the room uses the browser's speech recognition and speech synthesis (best in Chrome). For studio-quality voice (Deepgram Flux + Cartesia), add LiveKit keys to `.env.local` and run the agent in `../agent` (see its README). Typing works in every browser.

**Reset data.** Local data lives in `app/.data/db.json`. Delete it, or use Settings → Delete everything.

**Refresh the public question bank.** `node scripts/ingest-hf.mjs` pulls two Hugging Face interview datasets into `src/data/questions.hf.json`.

## How it fits together

| Piece | Where |
|---|---|
| Firstround model registry (name → Claude model + settings) | `src/lib/models.ts` |
| Field packs: interview style, rubric, stages, example follow-ups | `src/lib/fields.ts` |
| Interview brain: stage machine, coach notes, grader, streaming replies | `src/lib/brain.ts` |
| Claude calls: API, Claude CLI or offline (structured outputs, streaming, caching, fallbacks) | `src/lib/claude.ts`, `src/lib/claude-cli.ts`, `src/lib/ai.ts` |
| Prompts and output schemas | `src/lib/prompts.ts`, `src/lib/schemas.ts` |
| Retrieval over curated + public questions | `src/lib/retrieval.ts` |
| Offline demo stand-ins | `src/lib/mock.ts` |
| Interview room (browser voice, LiveKit voice, text) | `src/components/room/` |
| Local store (Supabase-shaped JSON) | `src/lib/db.ts` |

One endpoint runs every interview turn: `POST /api/interviews/[id]/reply`. The browser engine calls it directly. The LiveKit agent calls it from `llm_node`. So both voice modes behave the same.

Models used underneath: `claude-haiku-5-5` for live interviewer turns (thinking off, low effort), `claude-sonnet-5-5` for plans, grading, personas and reports, and `claude-opus-5-5` for the hiring-committee debrief. Sonnet and Opus calls enable server-side refusal fallbacks (`fallbacks: "default"`).

## Pages

`/` landing · `/onboarding` · `/home` · `/practice` (job → round → interviewer → format; the job step takes the company, role, ad and, optionally, who will interview you; the whole process on Pro) · `/invites/[id]` · `/interviewers/[id]` · `/interviews/[id]/room` · `/interviews/[id]/report` · `/progress` · `/explore` · `/companies/[slug]?role=` · `/contribute` · `/models` · `/pricing` · `/loops/[id]` · `/org/recruiter` · `/org/campus` · `/settings`

## Demo script (about 4 minutes)

1. Settings → turn on **Assessor view**.
2. Explore → search "Northwind" → *Software Engineer Intern, Backend* → the process (the online coding test is marked "Not simulated") → *Practise this round* on Technical interview → Lena is preselected → open her profile.
3. Join → start → answer the introduction, then give a vague testing answer ("I tested it manually"). The assessor panel marks testing as developing, and the next question follows up on it.
4. End → the report: strengths first, evidence quotes, *Practise this*.
5. Show `/models`, `/pricing` and `/org/recruiter`.

All companies and people in the seed data are fictional.
