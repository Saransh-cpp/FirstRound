# Firstround app

Voice mock-interview prototype. Design: [../docs/firstround-prototype-design.md](../docs/firstround-prototype-design.md).

## Run it

Needs Node 20.9 or later.

```bash
cd app
npm install
cp .env.example .env.local      # optional: add ANTHROPIC_API_KEY
npm run dev                     # development: http://localhost:3000
```

| Command | What it's for |
|---|---|
| `npm run dev` | Development mode: rebuilds as you edit, with extra checks. Slower. |
| `npm run build && npm start` | Production mode: the optimised app, as a deployment would run it. Same features. |
| `npm run dev:https` | Development over `https://localhost:3000` with a locally trusted certificate. Use it to test voice in Safari. The first run may ask for your password to install the certificate. |

**How the app reaches Claude.** The first match wins; `GET /api/status` shows which one is active.

1. `ANTHROPIC_API_KEY` is set → the **Anthropic API**. Fastest: replies stream, and prompt caching and refusal fallbacks are on.
2. No key, but the `claude` CLI is installed and logged in → **your Claude Code login**, one headless `claude -p` process per model call (no tools, no MCP servers, no session saved). Starting the CLI costs about a second, so live interviewer turns use a process started ahead of time for that interview: it waits for the candidate's answer, and the next one starts while the current reply streams. Measured: the interviewer's first words about 1 s after the answer (2.2 s without), the full reply in about 2 s. Each process answers one prompt and exits; idle ones close after 10 minutes or when the server stops.
3. Neither → **offline mode**: deterministic stand-ins, so every screen and flow works without Claude.

Force a mode with `FIRSTROUND_LLM=api|cli|offline`. CLI mode runs on your personal Claude plan, so it's for running the prototype yourself. Use an API key when other people use the app (for example a pilot).

**Other devices on your network.** `next dev` also prints a network address (`http://192.168.x.x:3000`). Pages work there, but browsers only allow the microphone and camera on `https://` or `localhost`, so voice falls back to typing (see [Voice](#voice)).

**Reset data.** Local data lives in `app/.data/db.json`. Delete it, or use Settings → Delete everything.

## A candidate's path

1. **Create a profile** with a CV and a professional background (LinkedIn PDF, pasted profile text or a short summary). Both are required before any interview. The **free week** starts now.
2. **Practice → The job.** Paste the job ad, or just type the company and role. *Who will interview you?* is optional: a title, a few lines or their public profile text. Or start from a company guide.
3. **The round.** The company's whole hiring process for that role. Pick a live interview round; online assessments are listed but marked "Not simulated".
4. **Your interviewer.** Preselected for the round, or the one you described.
5. **Format.** Coach or exam, timed (the default) or untimed, difficulty, speaking or typing, focus areas, goal. There is no length to choose: every interview is as long as the real round.
6. **Invitation.** The interviewer, what to expect, the company's process with this round highlighted, a microphone check. The natural voice starts downloading here.
7. **The call.** A pre-join screen, then a video-call-style room. You answer out loud (or type); the interviewer follows up on what you said.
8. **The report.** Strengths first, evidence quotes, and *Practise this* drills.
9. **After the free week**, Home and Practice ask you to buy 10 interviews (CHF 15) or subscribe to Pro (CHF 10 a month). Reports stay readable.

## Features

**Visitors and profiles.** Without a profile, the main screens (Home, Practice, Explore, Progress, Share an interview) are shown as a locked preview with a "Create profile" prompt; Pricing, Models and the recruiter and career-services pages stay public. Actions that change anything are refused by the server until a profile exists.

**Home and goals.** Home is configurable (Customize): a weekly interview target, the areas you want to practise next, and which sections show. Goals such as "Get an internship at Jump" collect interviews (new ones via *Add an interview*, or past ones), and progress, readiness over time and current levels are computed from their reports.

**Company guides and rounds.** Explore lists one guide per exact role (16 fictional companies, 19 roles, in `src/lib/companies.ts`) with a search bar and field filters. Each guide shows the role's whole hiring process with a *Practise this round* link per interview round. Each round gets its own interviewer, field model, stage shape (recruiter call, system design, project deep-dive…) and focus. Online assessments and take-home exercises can't be selected, and the API refuses them: Firstround practises live interviews only. Jobs without a guide use the usual process for their field. *The whole process* (Pro and the free week) creates every interview round in order, then a committee debrief.

**The job step.** Company and role fields win over what the ad says. With a known company and role, the ad is optional and the company guide is used.

**Interviewer profiles** show a professional background like a LinkedIn page: current role, previous roles, education, skills and languages. *Who will interview you?* on the job step (or *Model my interviewer* later) builds one from a title, a few lines or a pasted public profile. Contact details and anything personal are dropped, the display name is a pseudonym, and the pasted text isn't stored. The interviewer introduces themselves by name and role; the screen labels them as an AI interviewer, and they say so if asked.

**Real round length.** Every interview lasts as long as the real round: the company guide's duration (a 45-minute ML case is 45 minutes), or the usual duration for the field when there is no guide. The plan scales with it, about one answer every two minutes. *The whole process* gives each round its own real length. Only drills (one skill, three questions) are short.

**Timed and untimed interviews.** Timed is the default: a countdown for the round's real length, no pausing, and the interviewer closes when time is up. Untimed is the same round without the clock; it moves by stage and can be paused. Joining the room uses nothing; an interview is used only when the candidate presses Start, after a clear warning and a confirmation for timed ones.

**The interview room** looks like a video call: a pre-join screen ("Ready to join?") with your camera preview, then a call with the interviewer's camera off, your self-view (camera on or off, shown only to you, never recorded or sent), captions, and side panels for typing, notes or code, and the assessor view. You can type at any time. Sending while the interviewer speaks interrupts them, and the transcript keeps only the words you actually heard (the interviewer is told you cut in); while a reply is being prepared, Send waits. Typed answers show in the panel as soon as they're sent. The interviewer counts as speaking, and their caption appears, from the first sound, not when the reply's text arrives. After a reload, the pre-join offers *Rejoin*, and the interviewer repeats the last question.

**Plans.** Every new profile gets a free week with everything included (`trialEndsAt`, set when the profile is created). After that, the candidate buys 10 interviews (CHF 15, no expiry) or subscribes to Pro (CHF 10 a month); drills don't use a bought interview, and sharing a real interview adds one. Sponsor slots show only on browsing pages, only to profiles without a plan after the free week. Rules: `src/lib/entitlements.ts`. Billing: `src/app/api/billing` (applied directly here; Stripe Checkout in production).

## Voice

**The interviewer's voice.** By default the interviewer speaks with **Kokoro**, an open-source voice model (Apache-2.0, via `kokoro-js`) that runs on the candidate's own device with WebGPU, in a worker (`src/components/room/kokoro.worker.ts`).

- **Cost and privacy:** free, with no per-interview cost. Only the model download touches the network: about 330 MB from Hugging Face, once, cached by the browser. What the interviewer says is turned into speech on the device.
- **Before the call:** the download starts on the invitation page. The call screen shows progress, with an option to join with the browser's voice instead.
- **Pacing:** each part of a reply is generated while the part before it plays (`src/components/room/voice-plan.ts`). The first part is short, so the interviewer starts talking quickly. Each later part grows only as much as this device can generate in time, and parts break at sentence ends, otherwise at commas. Before a sentence starts, playback waits a moment if a later part wouldn't be ready, so any unavoidable pause falls between sentences, never in the middle of one. Kokoro's built-in silence is trimmed to natural pauses (about 0.35 s between sentences, 0.17 s at a comma), and loud peaks are limited to avoid clicks.
- **Device speed matters:** on a cool M1 MacBook Air, Chrome needs about 0.4 s to generate each second of speech, so speech flows. After long GPU use the fanless Air throttles to about 0.6–1.3×, and then short pauses (1–3 s) appear between sentences. Machines with fans (M1 Pro and up) or a discrete GPU stay fast. The very first use in a browser is also slower while it prepares the model for the GPU.
- **If it fails:** if the download fails it retries twice. If the device stops producing speech mid-call, the interviewer carries on in the browser's voice for the rest of the interview.
- **Voices:** each interviewer keeps one voice. Women use Heart or Bella; men use Michael, Fenrir or Puck. We use the full-precision model; half precision sounds clearly worse.
- **Limits:** English only. It can be turned off in Settings → *Natural interviewer voice*.

Without WebGPU (Firefox on macOS, older browsers), the WebAssembly fallback is 2–3× slower than real time, so the browser's own voice is used. Safari and all iOS browsers also use the browser's voice: their WebGPU stalls on this model after a sentence or two. In that case the room picks the best voice available: Edge's "Natural" voices, then macOS Premium or Enhanced voices (System Settings → Accessibility → Spoken Content → System voice → Manage Voices), then Chrome's Google voices.

**Listening (speech-to-text).** With `GOOGLE_CLOUD_API_KEY` set, the app records the microphone itself, tells speech from silence by its loudness, and sends each stretch of speech to Google at the next pause (`src/components/room/cloud-ears.ts`). The browser's speech recognition is never started, so any browser with a microphone will do; it has only been tested in Chrome. The answer counts as finished after 1.8 s of silence, or 3.2 s when it ends on a word like "and" or "because". Without the key, the browser's built-in speech recognition listens instead: Chrome and Edge send the audio to their own service, and Firefox has none.

| Where you open the app | Chrome / Edge | Safari |
|---|---|---|
| `http://localhost:3000` | Voice works | Use `npm run dev:https` to be sure |
| `http://192.168.x.x:3000` (another device) | Typing only: the microphone is blocked on non-secure pages | Typing only |
| Any `https://` address | Voice works | Voice works if Siri or Dictation is on |

When something blocks listening, the room says why: microphone blocked, no microphone found, the service unreachable, the language not supported, or Siri/Dictation turned off. After a long silence it suggests checking which microphone the browser uses.

**Studio voice (optional, paid beyond free tiers).** Deepgram Flux speech-to-text and Cartesia text-to-speech through LiveKit: add LiveKit keys to `.env.local` and run the agent in `../agent` (see its README).

## Deploying

The app needs a Node server: pages read and write `app/.data/db.json`, and every interview turn runs on the server. **GitHub Pages and other static hosting won't work.** Use a host that runs `npm run build && npm start` with a persistent disk for the data folder (for example Render, Railway or Fly.io), and set `ANTHROPIC_API_KEY` there when you have one. Hosting gives you `https://`, which voice needs.

**Guests and accounts.** Nobody signs in first. The Start page opens for everyone; a visitor becomes a guest (an account without email or password, known by a cookie, `POST /api/auth/guest`) when they start their first interview. After the interview the feedback is prepared as usual, then stays locked until the guest creates an account, which keeps the same data, or signs in to an existing one, which moves the guest's interview into it. The icon at the top right of the Start page leads to `/login` for both. Each account, guest or not, has its own data file, `users/<id>/db.json` in the data folder, and can delete itself from the Start page; guests older than 30 days are removed. Passwords are stored as salted scrypt hashes in `accounts.json`. There is no email check and no password reset yet. Anyone with the link can run an interview on the server's API keys without signing up, so set a spending limit on the keys.

**The assessment.** The one interview that can be started is a 15-minute assessment. It has eight fixed items in three parts: three on motivation, four technical (a warm-up, two of medium difficulty, one spoken exercise), one behavioural. Before the interview the planner writes, for each item, the question and the elements a good answer contains (`lib/assess-ai.ts`). The interviewer does not improvise (`lib/assess-brain.ts`): each item is its question and, rarely, one open follow-up. A follow-up is asked only when an answer is a few words, or when it leaves out something that matters and the part still has one to give (one in the technical part, one in the behavioural part), so the whole interview is about ten questions. A small model checks each answer against the elements to decide this; the score is graded afterwards on the corrected transcript. Elements earn 3, 2 or 0 points (unprompted, after a follow-up, never); an item is 60% content and 40% form (six rules, on the first answer; length is measured, not judged); the parts weigh 30/40/30. All numbers and wording are in `lib/assess.ts` and are proposals until calibrated on real interviews.

**Fly.io.** `Dockerfile` and `fly.toml` are in this folder: one small machine in Paris with a 1 GB disk mounted at `/data`. Keys are Fly secrets (`fly secrets set ANTHROPIC_API_KEY=… GOOGLE_CLOUD_API_KEY=… FR_SESSION_SECRET=…`), never files in the image. Deploy with `fly deploy --remote-only --ha=false` (one machine only, because the data is on its disk).

## How it fits together

| Piece | Where |
|---|---|
| Firstround model registry (name → Claude model + settings) | `src/lib/models.ts` |
| Field packs: interview style, rubric, stages, example follow-ups | `src/lib/fields.ts` |
| Company guides, hiring processes and round helpers | `src/lib/companies.ts` |
| Interview brain: stage machine, coach notes, grader, streaming replies | `src/lib/brain.ts` |
| Claude calls: API, Claude CLI or offline (structured outputs, streaming, caching, fallbacks) | `src/lib/claude.ts`, `src/lib/claude-cli.ts`, `src/lib/ai.ts` |
| Prompts and output schemas | `src/lib/prompts.ts`, `src/lib/schemas.ts` |
| Retrieval over curated + public questions | `src/lib/retrieval.ts` |
| Offline stand-ins | `src/lib/mock.ts` |
| Plans and entitlements | `src/lib/entitlements.ts`, `src/components/choose-plan.tsx` |
| Interview room (browser voice, natural voice, LiveKit voice, text) | `src/components/room/` |
| Local store (Supabase-shaped JSON) | `src/lib/db.ts` |

One endpoint runs every interview turn: `POST /api/interviews/[id]/reply`. The browser engine calls it directly. The LiveKit agent calls it from `llm_node`. So both voice modes behave the same.

Models used underneath: `claude-haiku-5-5` for live interviewer turns (thinking off, low effort), `claude-sonnet-5-5` for plans, grading, personas and reports, and `claude-opus-5-5` for the hiring-committee debrief. Sonnet and Opus calls enable server-side refusal fallbacks (`fallbacks: "default"`).

**Refresh the public question bank.** `node scripts/ingest-hf.mjs` pulls two Hugging Face interview datasets into `src/data/questions.hf.json`.

## Pages

`/` landing · `/onboarding` · `/home` · `/practice` (job → round → interviewer → format) · `/invites/[id]` · `/interviewers/[id]` · `/interviews/[id]/room` · `/interviews/[id]/report` · `/progress` · `/explore` · `/companies/[slug]?role=` · `/contribute` · `/models` · `/pricing` · `/loops/[id]` · `/org/recruiter` · `/org/campus` · `/settings`

## Demo script (about 4 minutes)

Open the app in Chrome on `localhost` (or an `https://` deployment), and do one interview beforehand so the natural voice is already downloaded.

1. Settings → turn on **Assessor view**.
2. Explore → search "Northwind" → *Software Engineer Intern, Backend* → the process (the online coding test is marked "Not simulated") → *Practise this round* on Technical interview → Lena is preselected → open her profile.
3. Join → start → answer the introduction, then give a vague testing answer ("I tested it manually"). The assessor panel marks testing as developing, and the next question follows up on it.
4. End → the report: strengths first, evidence quotes, *Practise this*.
5. Show `/pricing` (free week, then 10 interviews or Pro), `/models` and `/org/recruiter`.

All companies and people in the seed data are fictional.
