"""LiveKit Agents worker for Aria (Aura Skincare).

Run locally:
    python main.py console   # text/voice local test
    python main.py dev       # connect to LiveKit Cloud dev worker
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from typing import Any

from dotenv import load_dotenv
from livekit import rtc
from livekit.agents import (
    Agent,
    AgentSession,
    AutoSubscribe,
    JobContext,
    JobProcess,
    WorkerOptions,
    cli,
    room_io,
)
from livekit.plugins import noise_cancellation, sarvam

import db
import rules
from prompt import build_prompt
from records import build_call_record
from score import score_call
from settings import VoiceSettings, parse_settings
from tools import CallState, cancel_order, get_order_details, transfer_to_human

load_dotenv()

logger = logging.getLogger("aria.worker")
AGENT_NAME = os.environ.get("AGENT_NAME", "aria")

MAX_CALL_SECONDS = 300  # 5 minutes to protect free credits
SILENCE_CHECKIN_SECONDS = 8.0
SILENCE_GOODBYE_SECONDS = 8.0
GREETING = "Hi, this is Aria from Aura Skincare. How can I help?"


def _create_tts(settings: VoiceSettings) -> sarvam.TTS:
    return sarvam.TTS(
        model="bulbul:v4-flash",
        target_language_code=rules.tts_language_code(settings.language),
        speaker=settings.voice,
        pace=settings.speed,
    )


def prewarm(proc: JobProcess) -> None:
    """Warm up the TTS client before a caller joins to cut first-reply latency."""
    try:
        proc.userdata["default_tts"] = _create_tts(VoiceSettings())
    except Exception as exc:
        logger.warning("TTS prewarm skipped: %s", exc)


def _read_initial_settings(room: rtc.Room) -> VoiceSettings:
    for participant in room.remote_participants.values():
        if participant.metadata:
            try:
                return parse_settings(json.loads(participant.metadata))
            except json.JSONDecodeError:
                pass
    return VoiceSettings()


async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)
    await ctx.wait_for_participant()

    initial_settings = _read_initial_settings(ctx.room)
    call_id = await db.create_call(ctx.room.name)

    async def emit_ui(event_type: str, payload: dict[str, Any]) -> None:
        packet = json.dumps({"type": event_type, "data": payload, "at": time.time()}, default=str)
        try:
            await ctx.room.local_participant.publish_data(
                packet.encode("utf-8"),
                reliable=True,
                topic="ui",
            )
        except Exception as exc:
            logger.debug("UI data publish failed (%s): %s", event_type, exc)

    state = CallState(call_id=call_id, settings=initial_settings, emit=emit_ui)

    agent = Agent(
        instructions=build_prompt(initial_settings),
        tools=[get_order_details, cancel_order, transfer_to_human],
    )

    tts = ctx.proc.userdata.get("default_tts")
    if tts is None:
        tts = _create_tts(initial_settings)
    else:
        tts.update_options(
            pace=initial_settings.speed,
            speaker=initial_settings.voice,
            target_language_code=rules.tts_language_code(initial_settings.language),
        )
    last_tts_lang = rules.tts_language_code(initial_settings.language)
    # Sarvam's saaras:v4 plugin validates language against a fixed list (no "auto"),
    # so use hi-IN with codemix mode to cover Hindi + English + Hinglish callers.
    stt = sarvam.STT(
        model="saaras:v4",
        language="hi-IN",
        mode="codemix",
    )
    llm = sarvam.LLM(model="sarvam-105b-conversations")

    session: AgentSession[CallState] = AgentSession(
        userdata=state,
        stt=stt,
        llm=llm,
        tts=tts,
        vad=None,
        turn_detection="stt",
        min_endpointing_delay=0.25,
        allow_interruptions=True,
        min_interruption_words=1,
        preemptive_generation=True,
        max_tool_steps=3,
    )

    silence_task: asyncio.Task[None] | None = None
    ending = False

    def cancel_silence_timer() -> None:
        nonlocal silence_task
        if silence_task and not silence_task.done():
            silence_task.cancel()
        silence_task = None

    async def _silence_watchdog() -> None:
        try:
            await asyncio.sleep(SILENCE_CHECKIN_SECONDS)
            await session.say("Are you still there?", allow_interruptions=True)
            await asyncio.sleep(SILENCE_GOODBYE_SECONDS)
            await session.say(
                "Since I haven't heard back, I'll end this call now. Feel free to call again anytime!",
                allow_interruptions=False,
            )
            await ctx.room.disconnect()
        except asyncio.CancelledError:
            return

    def start_silence_timer() -> None:
        nonlocal silence_task
        cancel_silence_timer()
        if not ending:
            silence_task = asyncio.create_task(_silence_watchdog())

    async def _max_duration_guard() -> None:
        await asyncio.sleep(MAX_CALL_SECONDS)
        if not ending:
            await emit_ui("error", {"component": "limit", "message": "Maximum 5-minute call limit reached."})
            await session.say("We have reached the 5-minute call limit. Goodbye!", allow_interruptions=False)
            await ctx.room.disconnect()

    max_call_task = asyncio.create_task(_max_duration_guard())

    # Live settings RPC: browser -> agent
    @ctx.room.local_participant.register_rpc_method("update_settings")
    async def handle_update_settings(data: rtc.RpcInvocationData) -> str:
        try:
            raw = json.loads(data.payload)
            updated = parse_settings(raw)
        except Exception:
            return json.dumps({"ok": False, "error": "Invalid settings payload"})

        nonlocal last_tts_lang
        state.settings = updated
        next_lang_code = rules.tts_language_code(updated.language)
        tts.update_options(
            pace=updated.speed,
            speaker=updated.voice,
            target_language_code=next_lang_code,
        )
        last_tts_lang = next_lang_code
        await agent.update_instructions(build_prompt(updated))
        return json.dumps({"ok": True, "settings": updated.to_dict()})

    # Track user/assistant turns, latency, and silence timer.
    @session.on("conversation_item_added")
    def on_item(ev: Any) -> None:
        item = getattr(ev, "item", None)
        if item is None:
            return
        role = getattr(item, "role", None)
        text = (getattr(item, "text_content", "") or "").strip()
        if role not in ("user", "assistant") or not text:
            return

        nonlocal last_tts_lang
        latency_ms: int | None = None
        if role == "user":
            state.user_turn_no += 1
            state.last_user_text = text
            cancel_silence_timer()
            if state.settings.language == "auto":
                next_lang_code = rules.tts_language_code(rules.detect_language(text))
                if next_lang_code != last_tts_lang:
                    tts.update_options(target_language_code=next_lang_code)
                    last_tts_lang = next_lang_code
        else:
            metrics = getattr(item, "metrics", None) or {}
            e2e = metrics.get("e2e_latency")
            if isinstance(e2e, (int, float)):
                latency_ms = int(round(e2e * 1000))

        state.turns.append({"role": role, "text": text, "latency_ms": latency_ms})
        asyncio.create_task(db.save_turn(call_id, role, text, latency_ms))
        asyncio.create_task(emit_ui("turn", {"role": role, "text": text, "latency_ms": latency_ms}))

    @session.on("agent_state_changed")
    def on_agent_state(ev: Any) -> None:
        new_state = str(getattr(ev, "new_state", ""))
        if new_state == "listening":
            start_silence_timer()
        else:
            cancel_silence_timer()

    @session.on("error")
    def on_error(ev: Any) -> None:
        err = getattr(ev, "error", None)
        msg = str(err or "Voice pipeline error")
        logger.error("Agent pipeline error: %s", msg)
        asyncio.create_task(emit_ui("error", {"component": "pipeline", "message": msg}))

    async def on_shutdown() -> None:
        nonlocal ending
        ending = True
        cancel_silence_timer()
        max_call_task.cancel()
        try:
            # Build record and quality score concurrently to cut shutdown time in half.
            record, score = await asyncio.gather(
                build_call_record(state),
                score_call(state),
            )
            await db.finish_call(call_id, "ended", record, score)
            await emit_ui("call_ended", {"call_id": call_id, "record": record, "score": score})
        except Exception as exc:
            logger.exception("Failed to save call record: %s", exc)

    ctx.add_shutdown_callback(on_shutdown)

    await session.start(
        agent=agent,
        room=ctx.room,
        room_options=room_io.RoomOptions(
            audio_input=room_io.AudioInputOptions(
                noise_cancellation=noise_cancellation.BVC(),
            ),
        ),
    )

    await emit_ui("call_started", {"call_id": call_id})
    await session.say(GREETING, allow_interruptions=True)


if __name__ == "__main__":
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            prewarm_fnc=prewarm,
            agent_name=AGENT_NAME,
        )
    )
