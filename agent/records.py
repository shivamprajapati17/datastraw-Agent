"""Post-call record builder.

Code fills all factual fields; the LLM fills only intent, sentiment, language,
and a short summary, with safe fallbacks if the LLM call fails.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

import httpx

from rules import detect_language
from tools import CallState

logger = logging.getLogger("aria.records")

SARVAM_CHAT_URL = "https://api.sarvam.ai/v1/chat/completions"

_http_client: httpx.AsyncClient | None = None


def _get_http_client() -> httpx.AsyncClient:
    """Reuse a single async HTTP client to avoid repeated TLS handshakes."""
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(timeout=15.0)
    return _http_client


async def _call_sarvam_json(prompt: str) -> dict[str, Any] | None:
    """Call Sarvam chat completions and parse a JSON object response."""
    api_key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        client = _get_http_client()
        resp = await client.post(
            SARVAM_CHAT_URL,
            headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
            json={
                "model": "sarvam-105b-conversations",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.1,
            },
        )
        resp.raise_for_status()
        content = resp.json()["choices"][0]["message"]["content"]
        start = content.find("{")
        end = content.rfind("}")
        if start == -1 or end == -1:
            return None
        parsed = json.loads(content[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except Exception as exc:
        logger.warning("Sarvam JSON call failed: %s", exc)
        return None


def _derive_resolution_status(state: CallState) -> str:
    if state.handed_off:
        return "HANDED_OFF"
    if any(ev["name"] in ("get_order_details", "cancel_order") and ev["result"].get("ok") for ev in state.tool_events):
        return "RESOLVED"
    return "UNRESOLVED"


def _fallback_language(state: CallState) -> str:
    user_lines = [t["text"] for t in state.turns if t["role"] == "user"]
    if not user_lines:
        return state.settings.language if state.settings.language != "auto" else "en"
    return detect_language(" ".join(user_lines))


async def build_call_record(state: CallState) -> dict[str, Any]:
    """Assemble the validated post-call JSON record."""
    transcript_text = "\n".join(f"{t['role']}: {t['text']}" for t in state.turns)
    llm_fields = await _call_sarvam_json(
        "Summarize this Aura Skincare support call as strict JSON with keys: "
        "customer_intent (short string), customer_sentiment (positive|neutral|negative), "
        "language (en|hi|hinglish), call_summary (1-2 sentences).\n\n"
        f"Transcript:\n{transcript_text}"
    )

    intent = str((llm_fields or {}).get("customer_intent") or "general_inquiry")[:80]
    sentiment = str((llm_fields or {}).get("customer_sentiment") or "neutral").lower()
    if sentiment not in ("positive", "neutral", "negative"):
        sentiment = "neutral"

    language = str((llm_fields or {}).get("language") or _fallback_language(state)).lower()
    if language not in ("en", "hi", "hinglish"):
        language = _fallback_language(state)

    summary = str((llm_fields or {}).get("call_summary") or "Call ended.").strip()[:400]

    # Code owns every factual field.
    return {
        "call_id": state.call_id,
        "order_id": state.last_order_id,
        "customer_verified": bool(state.verified),
        "customer_intent": intent,
        "customer_sentiment": sentiment,
        "language": language,
        "tools_used": list(dict.fromkeys(state.tools_used)),
        "handed_off_to_human": state.handed_off,
        "resolution_status": _derive_resolution_status(state),
        "voice_settings": state.settings.to_dict(),
        "call_summary": summary,
    }
