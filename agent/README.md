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

When LiveKit keys are present, the room connects over WebRTC and dispatches this agent (`firstround-interviewer`) with the interview id. Without keys, the room falls back to browser speech.

Turn-taking is deliberately patient (Flux `eot_threshold` 0.8, `eot_timeout_ms` 6000) because candidates pause to think. The Pause button mutes the microphone so the turn doesn't end.
