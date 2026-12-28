import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const livekitConfigured = Boolean(
    process.env.LIVEKIT_URL &&
    process.env.LIVEKIT_API_KEY &&
    process.env.LIVEKIT_API_SECRET,
  );
  const databaseConfigured = Boolean(process.env.DATABASE_URL);
  const sarvamConfigured = Boolean(process.env.SARVAM_API_KEY);

  let database = "unknown";
  if (databaseConfigured) {
    try {
      await getPool().query("SELECT 1");
      database = "ok";
    } catch {
      database = "error";
    }
  }

  const ok = livekitConfigured && databaseConfigured && sarvamConfigured && database === "ok";
  return NextResponse.json(
    {
      status: ok ? "ok" : "degraded",
      livekit: livekitConfigured ? "configured" : "missing",
      sarvam: sarvamConfigured ? "configured" : "missing",
      database,
    },
    { status: ok ? 200 : 503 },
  );
}
