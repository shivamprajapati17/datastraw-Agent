import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!/^CALL-\d{4,}$/.test(id)) {
    return NextResponse.json({ error: "Invalid call ID" }, { status: 400 });
  }

  try {
    const pool = getPool();
    const callRes = await pool.query(
      `SELECT id, room, started_at, ended_at, status, record, score
       FROM calls
       WHERE id = $1`,
      [id],
    );
    if (callRes.rows.length === 0) {
      return NextResponse.json({ error: "Call not found" }, { status: 404 });
    }

    const [turnsRes, toolsRes, handoffsRes] = await Promise.all([
      pool.query(
        `SELECT id, role, text, at, latency_ms
         FROM turns
         WHERE call_id = $1
         ORDER BY at ASC, id ASC`,
        [id],
      ),
      pool.query(
        `SELECT id, name, args, result, at
         FROM tool_events
         WHERE call_id = $1
         ORDER BY at ASC, id ASC`,
        [id],
      ),
      pool.query(
        `SELECT id, customer, order_id, reason, summary, at
         FROM handoffs
         WHERE call_id = $1
         ORDER BY at ASC, id ASC`,
        [id],
      ),
    ]);

    return NextResponse.json({
      call: callRes.rows[0],
      turns: turnsRes.rows,
      tool_events: toolsRes.rows,
      handoffs: handoffsRes.rows,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load call";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
