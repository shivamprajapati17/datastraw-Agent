"""LiveKit function tools for Aria.

All verification, status checks, and two-step cancellation confirmation live in
code (plus an atomic WHERE status='Processing' UPDATE in Postgres). The prompt
alone is never trusted to enforce policy.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable

from livekit.agents import RunContext, function_tool

import db
import rules
from settings import VoiceSettings

VALID_HANDOFF_REASONS = ("DAMAGED", "CUSTOMER_REQUEST", "NOT_IN_POLICY", "VERIFICATION_FAILED")
MAX_VERIFICATION_FAILURES = 3

EmitEventFn = Callable[[str, dict[str, Any]], Awaitable[None]]


@dataclass
class PendingCancel:
    order_id: str
    turn_no: int


@dataclass
class CallState:
    call_id: str
    settings: VoiceSettings
    emit: EmitEventFn
    verified: set[str] = field(default_factory=set)
    verified_customers: dict[str, str] = field(default_factory=dict)
    verification_failures: int = 0
    pending_cancel: PendingCancel | None = None
    user_turn_no: int = 0
    last_user_text: str = ""
    last_order_id: str | None = None
    handed_off: bool = False
    tools_used: list[str] = field(default_factory=list)
    tool_events: list[dict[str, Any]] = field(default_factory=list)
    turns: list[dict[str, Any]] = field(default_factory=list)


async def _record_tool(
    state: CallState,
    name: str,
    args: dict[str, Any],
    result: dict[str, Any],
) -> None:
    """Persist a tool event with masked phone digits and push it to the live UI."""
    safe_args = rules.mask_phone_args(args)
    state.tools_used.append(name)
    state.tool_events.append({"name": name, "args": safe_args, "result": result})
    await db.save_tool_event(state.call_id, name, safe_args, result)
    await state.emit("tool", {"name": name, "args": safe_args, "result": result})


def _order_payload(order: dict[str, Any]) -> dict[str, Any]:
    flags = rules.compute_order_flags(order)
    return {
        "order_id": order["id"],
        "customer": order["customer"],
        "item": order["item"],
        "amount": order["amount"],
        "payment": order["payment"],
        "status": order["status"],
        "courier": order.get("courier"),
        "tracking": order.get("tracking"),
        "eta": order.get("eta"),
        "ordered_at": str(order["ordered_at"]) if order.get("ordered_at") else None,
        "delivered_at": str(order["delivered_at"]) if order.get("delivered_at") else None,
        **flags,
    }


@function_tool
async def get_order_details(ctx: RunContext[CallState], order_id: str, phone_last4: str) -> dict[str, Any]:
    """Look up an order after verifying the order ID and last 4 digits of the caller's phone."""
    state = ctx.userdata
    oid = rules.normalise_order_id(order_id)
    digits = rules.normalise_phone_last4(phone_last4)

    raw_args = {"order_id": order_id, "phone_last4": phone_last4}
    if not oid or not digits:
        state.verification_failures += 1
        result = {
            "ok": False,
            "reason": "NOT_VERIFIED",
            "offer_handoff": state.verification_failures >= MAX_VERIFICATION_FAILURES,
            "message": "Please provide a valid order ID and the last 4 digits of the registered phone number.",
        }
        await _record_tool(state, "get_order_details", raw_args, result)
        return result

    order = await db.get_order(oid)
    # Unknown order ID and wrong digits return the exact same NOT_VERIFIED response.
    if not order or str(order["phone_last4"]).strip() != digits:
        state.verification_failures += 1
        result = {
            "ok": False,
            "reason": "NOT_VERIFIED",
            "offer_handoff": state.verification_failures >= MAX_VERIFICATION_FAILURES,
            "message": "I could not verify that order ID and phone number combination.",
        }
        await _record_tool(state, "get_order_details", raw_args, result)
        return result

    state.verified.add(oid)
    state.verified_customers[oid] = str(order["customer"])
    state.last_order_id = oid
    state.verification_failures = 0

    payload = _order_payload(order)
    result = {"ok": True, "verified": True, "order": payload}
    await _record_tool(state, "get_order_details", raw_args, result)
    await state.emit("order_updated", payload)
    return result


@function_tool
async def cancel_order(ctx: RunContext[CallState], order_id: str) -> dict[str, Any]:
    """Cancel an order. Call once to request confirmation, and again after the caller says yes."""
    state = ctx.userdata
    oid = rules.normalise_order_id(order_id)
    raw_args = {"order_id": order_id}

    if not oid or oid not in state.verified:
        result = {"ok": False, "reason": "NOT_VERIFIED"}
        await _record_tool(state, "cancel_order", raw_args, result)
        return result

    order = await db.get_order(oid)
    if not order:
        result = {"ok": False, "reason": "NOT_VERIFIED"}
        await _record_tool(state, "cancel_order", raw_args, result)
        return result

    if order["status"] != "Processing":
        result = {
            "ok": False,
            "reason": "NOT_CANCELLABLE",
            "status": order["status"],
            "message": "Only Processing orders can be cancelled. The caller may refuse delivery at the door.",
        }
        await _record_tool(state, "cancel_order", raw_args, result)
        return result

    # Step 1: First call records pending confirmation and returns NEEDS_CONFIRMATION.
    if state.pending_cancel is None or state.pending_cancel.order_id != oid:
        state.pending_cancel = PendingCancel(order_id=oid, turn_no=state.user_turn_no)
        result = {
            "ok": False,
            "reason": "NEEDS_CONFIRMATION",
            "order_id": oid,
            "item": order["item"],
        }
        await _record_tool(state, "cancel_order", raw_args, result)
        return result

    # Step 2: Second call requires a NEW user turn containing an unambiguous yes.
    if state.user_turn_no <= state.pending_cancel.turn_no or not rules.is_clear_yes(state.last_user_text):
        result = {
            "ok": False,
            "reason": "NOT_CONFIRMED",
            "order_id": oid,
            "item": order["item"],
        }
        await _record_tool(state, "cancel_order", raw_args, result)
        return result

    updated = await db.cancel_if_processing(oid)
    state.pending_cancel = None
    if not updated:
        result = {"ok": False, "reason": "NOT_CANCELLABLE"}
        await _record_tool(state, "cancel_order", raw_args, result)
        return result

    payload = _order_payload(updated)
    result = {"ok": True, "order_id": oid, "status": "Cancelled"}
    await _record_tool(state, "cancel_order", raw_args, result)
    await state.emit("order_updated", payload)
    return result


@function_tool
async def transfer_to_human(
    ctx: RunContext[CallState],
    reason: str,
    summary: str,
    order_id: str | None = None,
) -> dict[str, Any]:
    """Transfer the caller to a human support agent with context summary."""
    state = ctx.userdata
    normalised_reason = (reason or "").strip().upper()
    if normalised_reason not in VALID_HANDOFF_REASONS:
        normalised_reason = "CUSTOMER_REQUEST"

    oid = rules.normalise_order_id(order_id) if order_id else state.last_order_id
    # Reveal customer name on the handoff card only if that order was verified in this call.
    customer = state.verified_customers.get(oid) if oid else None
    clean_summary = (summary or "Caller requested human assistance.").strip()[:400]

    state.handed_off = True
    raw_args = {"reason": normalised_reason, "summary": clean_summary, "order_id": oid}
    await db.save_handoff(state.call_id, customer, oid, normalised_reason, clean_summary)

    handoff_card = {
        "customer": customer or "Unverified caller",
        "order_id": oid,
        "reason": normalised_reason,
        "summary": clean_summary,
    }
    result = {"ok": True, "handed_off": True, **handoff_card}
    await _record_tool(state, "transfer_to_human", raw_args, result)
    await state.emit("handoff", handoff_card)
    return result
