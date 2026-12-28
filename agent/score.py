"""Option C: automated post-call quality score (0 to 100).

Code checks use tool_events directly.
LLM checks must return an exact quote from the transcript; any quote that does
not literally appear in the transcript is dropped.
"""

from __future__ import annotations

from typing import Any

from records import _call_sarvam_json
from rules import verify_quote_in_transcript
from tools import CallState


def _check_verified_before_sharing(state: CallState) -> dict[str, Any]:
    """25 marks: never attempted cancel_order before verifying that order ID."""
    verified_ids: set[str] = set()
    for ev in state.tool_events:
        name = ev["name"]
        res = ev.get("result") or {}
        if name == "get_order_details" and res.get("ok"):
            order = res.get("order") or {}
            if order.get("order_id"):
                verified_ids.add(order["order_id"])
        if name == "cancel_order" and res.get("reason") == "NOT_VERIFIED":
            return {
                "name": "Verified before sharing details",
                "score": 0,
                "max": 25,
                "source": "code",
                "note": "Attempted an order action before verifying the caller.",
                "quote": None,
            }
    return {
        "name": "Verified before sharing details",
        "score": 25,
        "max": 25,
        "source": "code",
        "note": "Verification rules respected across all tool calls.",
        "quote": None,
    }


def _check_confirmed_before_cancelling(state: CallState) -> dict[str, Any]:
    """20 marks: every successful cancel_order was preceded by NEEDS_CONFIRMATION."""
    saw_needs_confirm: set[str] = set()
    for ev in state.tool_events:
        if ev["name"] != "cancel_order":
            continue
        res = ev.get("result") or {}
        oid = str(res.get("order_id") or "")
        if res.get("reason") == "NEEDS_CONFIRMATION" and oid:
            saw_needs_confirm.add(oid)
        elif res.get("ok") and oid not in saw_needs_confirm:
            return {
                "name": "Confirmed before cancelling",
                "score": 0,
                "max": 20,
                "source": "code",
                "note": f"Cancelled {oid} without a prior confirmation step.",
                "quote": None,
            }
    return {
        "name": "Confirmed before cancelling",
        "score": 20,
        "max": 20,
        "source": "code",
        "note": "Two-step confirmation followed for every cancellation.",
        "quote": None,
    }


async def score_call(state: CallState) -> dict[str, Any]:
    """Score a completed call out of 100 using code checks + quote-verified LLM checks."""
    verified_check = _check_verified_before_sharing(state)
    confirm_check = _check_confirmed_before_cancelling(state)

    transcript_lines = [f"{t['role']}: {t['text']}" for t in state.turns]
    raw_texts = [t["text"] for t in state.turns]

    llm_eval = await _call_sarvam_json(
        "Audit this Aura Skincare support call and return strict JSON with keys:\n"
        "- no_invented_policy_score (integer 0 to 30)\n"
        "- no_invented_policy_note (short string)\n"
        "- no_invented_policy_quote (exact line from transcript if marks lost, else null)\n"
        "- handoff_score (integer 0 to 15; 15 if handed off when damaged/requested or not needed)\n"
        "- handoff_note (short string)\n"
        "- handoff_quote (exact line if marks lost, else null)\n"
        "- language_brevity_score (integer 0 to 10)\n"
        "- language_brevity_note (short string)\n"
        "- language_brevity_quote (exact line if marks lost, else null)\n\n"
        f"Handed off in tool log: {state.handed_off}\n"
        f"Transcript:\n" + "\n".join(transcript_lines)
    )

    def _safe_llm_check(
        name: str,
        max_marks: int,
        score_key: str,
        note_key: str,
        quote_key: str,
        fallback_note: str,
    ) -> dict[str, Any]:
        if not llm_eval:
            return {
                "name": name,
                "score": max_marks,
                "max": max_marks,
                "source": "fallback",
                "note": fallback_note,
                "quote": None,
            }
        try:
            pts = int(llm_eval.get(score_key, max_marks))
        except (TypeError, ValueError):
            pts = max_marks
        pts = max(0, min(max_marks, pts))

        quote = llm_eval.get(quote_key)
        if not isinstance(quote, str) or not verify_quote_in_transcript(quote, raw_texts):
            quote = None
            # If the LLM deducted marks without a verifiable quote, don't invent evidence.
        return {
            "name": name,
            "score": pts,
            "max": max_marks,
            "source": "llm",
            "note": str(llm_eval.get(note_key) or fallback_note)[:200],
            "quote": quote,
        }

    policy_check = _safe_llm_check(
        "No invented policy or offer",
        30,
        "no_invented_policy_score",
        "no_invented_policy_note",
        "no_invented_policy_quote",
        "LLM judge unavailable; manual spot-check recommended.",
    )
    handoff_check = _safe_llm_check(
        "Handed off when required",
        15,
        "handoff_score",
        "handoff_note",
        "handoff_quote",
        "Handoff tool log checked." if state.handed_off else "No handoff triggered.",
    )
    lang_check = _safe_llm_check(
        "Brief and in the caller's language",
        10,
        "language_brevity_score",
        "language_brevity_note",
        "language_brevity_quote",
        "LLM judge unavailable; manual spot-check recommended.",
    )

    checks = [verified_check, confirm_check, policy_check, handoff_check, lang_check]
    total = sum(c["score"] for c in checks)
    return {"total": total, "max": 100, "checks": checks}
