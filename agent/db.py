"""Minimal asyncpg database access for the Aria agent worker."""

from __future__ import annotations

import json
import os
from typing import Any

import asyncpg

from rules import mask_phone_args

_pool: asyncpg.Pool | None = None


async def get_pool() -> asyncpg.Pool:
    """Return a shared connection pool, creating it on first use."""
    global _pool
    if _pool is None:
        dsn = os.environ.get("DATABASE_URL", "")
        if not dsn:
            raise RuntimeError("DATABASE_URL is not set")
        _pool = await asyncpg.create_pool(dsn=dsn, min_size=1, max_size=5)
    return _pool


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


async def get_order(order_id: str) -> dict[str, Any] | None:
    pool = await get_pool()
    row = await pool.fetchrow(
        """
        SELECT id, customer, phone_last4, item, amount, payment,
               status, courier, tracking, ordered_at, delivered_at, eta
        FROM orders
        WHERE id = $1
        """,
        order_id,
    )
    return dict(row) if row else None


async def cancel_if_processing(order_id: str) -> dict[str, Any] | None:
    """Atomically cancel an order only if Processing, returning the updated row in one round-trip."""
    pool = await get_pool()
    row = await pool.fetchrow(
        """
        UPDATE orders
        SET status = 'Cancelled'
        WHERE id = $1 AND status = 'Processing'
        RETURNING id, customer, phone_last4, item, amount, payment,
                  status, courier, tracking, ordered_at, delivered_at, eta
        """,
        order_id,
    )
    return dict(row) if row else None


async def create_call(room: str) -> str:
    pool = await get_pool()
    row = await pool.fetchrow(
        "INSERT INTO calls (room, status) VALUES ($1, 'active') RETURNING id",
        room,
    )
    return str(row["id"])


async def save_turn(
    call_id: str,
    role: str,
    text: str,
    latency_ms: int | None = None,
) -> None:
    pool = await get_pool()
    await pool.execute(
        """
        INSERT INTO turns (call_id, role, text, latency_ms)
        VALUES ($1, $2, $3, $4)
        """,
        call_id,
        role,
        text,
        latency_ms,
    )


async def save_tool_event(
    call_id: str,
    name: str,
    args: dict[str, Any],
    result: dict[str, Any],
) -> None:
    pool = await get_pool()
    safe_args = mask_phone_args(args)
    await pool.execute(
        """
        INSERT INTO tool_events (call_id, name, args, result)
        VALUES ($1, $2, $3::jsonb, $4::jsonb)
        """,
        call_id,
        name,
        json.dumps(safe_args, default=str),
        json.dumps(result, default=str),
    )


async def save_handoff(
    call_id: str,
    customer: str | None,
    order_id: str | None,
    reason: str,
    summary: str,
) -> None:
    pool = await get_pool()
    await pool.execute(
        """
        INSERT INTO handoffs (call_id, customer, order_id, reason, summary)
        VALUES ($1, $2, $3, $4, $5)
        """,
        call_id,
        customer,
        order_id,
        reason,
        summary,
    )


async def finish_call(
    call_id: str,
    status: str,
    record: dict[str, Any],
    score: dict[str, Any] | None,
) -> None:
    pool = await get_pool()
    await pool.execute(
        """
        UPDATE calls
        SET ended_at = NOW(),
            status = $2,
            record = $3::jsonb,
            score = $4::jsonb
        WHERE id = $1
        """,
        call_id,
        status,
        json.dumps(record, default=str),
        json.dumps(score, default=str) if score is not None else None,
    )
