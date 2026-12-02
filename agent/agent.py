"""Firstround interview agent (LiveKit Agents 1.9).

This process only handles audio:
  candidate speech -> Deepgram Flux (LiveKit Inference) -> Firstround app /reply
  -> streamed interviewer text -> Cartesia (LiveKit Inference) -> candidate

The interview itself (field interviewer model, grader, coach notes, stage
machine, transcript) runs in the Next.js app, so the browser-speech mode and
this LiveKit mode behave the same.

Run locally:  uv run agent.py dev
"""

from __future__ import annotations

import json
import logging
import os
from collections.abc import AsyncIterable
from typing import Any

import httpx
from dotenv import load_dotenv
from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    JobContext,
    JobProcess,
    ModelSettings,
    cli,
    inference,
    llm,
)
from livekit.plugins import silero

load_dotenv(".env.local")
logger = logging.getLogger("firstround-agent")

AGENT_NAME = "firstround-interviewer"
SECRET = os.getenv("FR_AGENT_SECRET", "")
# Cartesia voice ids per persona voice. Override with your own voices.
VOICES = {
    "female": os.getenv("FR_VOICE_FEMALE", "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc"),
    "male": os.getenv("FR_VOICE_MALE", ""),
}


class AppLLM(llm.LLM):
    """Placeholder so the session generates replies. The reply text comes from
    Interviewer.llm_node, which streams from the Firstround app instead."""

    def chat(self, **kwargs: Any) -> llm.LLMStream:  # type: ignore[override]
        raise NotImplementedError("Replies are produced by Interviewer.llm_node")


class Interviewer(Agent):
    def __init__(self, interview_id: str, app_url: str) -> None:
        super().__init__(instructions="Firstround interviewer. Interview logic runs in the Firstround app.")
        self.interview_id = interview_id
        self.app_url = app_url.rstrip("/")
        self.http = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0))

    async def on_enter(self) -> None:
        # Empty input -> the app returns the interviewer's opening line.
        self.session.generate_reply()

    async def llm_node(
        self, chat_ctx: llm.ChatContext, tools: list[llm.Tool], model_settings: ModelSettings
    ) -> AsyncIterable[str]:
        text, turn_id = "", None
        for item in reversed(chat_ctx.items):
            if getattr(item, "type", None) == "message":
                if item.role == "user":
                    text, turn_id = item.text_content or "", item.id
                break
        url = f"{self.app_url}/api/interviews/{self.interview_id}/reply"
        headers = {"x-fr-agent": "1", "x-fr-agent-secret": SECRET}
        try:
            async with self.http.stream(
                "POST", url, json={"text": text, "clientTurnId": turn_id}, headers=headers
            ) as resp:
                async for chunk in resp.aiter_text():
                    if chunk:
                        yield chunk
        except httpx.HTTPError as err:
            logger.error("reply request failed: %s", err)
            yield "Sorry, I lost the connection for a moment. Could you say that again?"


def prewarm(proc: JobProcess) -> None:
    proc.userdata["vad"] = silero.VAD.load()


server = AgentServer(setup_fnc=prewarm)


@server.rtc_session(agent_name=AGENT_NAME)
async def entrypoint(ctx: JobContext) -> None:
    meta = json.loads(ctx.job.metadata or "{}")
    interview_id = meta["interviewId"]
    app_url = os.getenv("FR_APP_URL") or meta.get("appUrl", "http://localhost:3000")
    language = meta.get("language", "en-US")
    english = language.startswith("en")
    voice = VOICES.get(meta.get("voice", "female")) or None

    stt = inference.STT(
        model="deepgram/flux-general-en" if english else "deepgram/flux-general-multi",
        language=language[:2],
        extra_kwargs={
            "keyterm": meta.get("keyterms", [])[:20],
            # Patient end-of-turn: candidates pause to think mid-answer.
            "eot_threshold": 0.8,
            "eot_timeout_ms": 6000,
        },
    )
    tts = inference.TTS(model="cartesia/sonic-3", voice=voice) if voice else inference.TTS(model="cartesia/sonic-3")

    session = AgentSession(
        stt=stt,
        llm=AppLLM(),
        tts=tts,
        vad=ctx.proc.userdata["vad"],
        turn_handling={
            "turn_detection": "stt",
            "endpointing": {"min_delay": 0.8, "max_delay": 6.0},
            # Off: each reply call records a turn in the app, so no speculative calls.
            "preemptive_generation": {"enabled": False},
        },
    )
    await session.start(agent=Interviewer(interview_id, app_url), room=ctx.room)


if __name__ == "__main__":
    cli.run_app(server)
