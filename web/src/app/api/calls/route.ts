import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const pool = getPool();
    const { rows } = await pool.query(
      `SELECT id, room, started_at, ended_at, status, record, score
       FROM calls
       ORDER BY started_at DESC
       LIMIT 100`,
    );
    return NextResponse.json({ calls: rows });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load calls";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
