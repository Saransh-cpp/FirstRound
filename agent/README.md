# Firstround voice agent (LiveKit)

Optional studio-quality voice for the interview room: Deepgram Flux speech-to-text and Cartesia text-to-speech through LiveKit Inference. The interview logic stays in the app. This agent streams each turn from `POST /api/interviews/[id]/reply`.

## Run

1. Create a free LiveKit Cloud project and copy its URL, API key and secret into **both** `app/.env.local` and `agent/.env.local` (see `.env.example`).
2. Start the app (`cd app && npm run dev`).
3. Start the agent:

```bash
cd agent
uv sync
uv run agent.py dev
```

When LiveKit keys are present, the room connects over WebRTC and dispatches this agent (`firstround-interviewer`) with the interview id. Without keys, the room uses the free browser path instead: the natural voice (Kokoro, running on the candidate's device) to speak and the browser's speech recognition to listen. See "Voice" in `app/README.md`.

**Cost.** LiveKit Cloud, Deepgram and Cartesia all charge beyond their free tiers. As of December 2026, LiveKit's free Build plan includes 1,000 agent minutes a month (a hard cap, no overage billing), and Cartesia's free plan includes 20,000 credits a month, roughly 27 minutes of speech and meant for testing. Enough for a demo, not for a pilot.

Turn-taking is deliberately patient (Flux `eot_threshold` 0.8, `eot_timeout_ms` 6000) because candidates pause to think. The Pause button mutes the microphone so the turn doesn't end.
