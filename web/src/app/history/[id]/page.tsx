import Link from "next/link";
import { notFound } from "next/navigation";
import { getPool } from "@/lib/db";
import { CopyButton } from "@/components/CopyButton";
import { ScoreCard } from "@/components/ScoreCard";
import type { CallRecord, CallScore, HandoffCard, ToolEvent, TranscriptTurn } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function CallDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^CALL-\d{4,}$/.test(id)) notFound();

  const pool = getPool();
  const callRes = await pool.query(
    `SELECT id, room, started_at, ended_at, status, record, score FROM calls WHERE id = $1`,
    [id],
  );
  if (callRes.rows.length === 0) notFound();

  const call = callRes.rows[0] as {
    id: string;
    room: string;
    started_at: string;
    ended_at: string | null;
    status: string;
    record: CallRecord | null;
    score: CallScore | null;
  };

  const [turnsRes, toolsRes, handoffsRes] = await Promise.all([
    pool.query(
      `SELECT id, role, text, at, latency_ms FROM turns WHERE call_id = $1 ORDER BY at ASC, id ASC`,
      [id],
    ),
    pool.query(
      `SELECT id, name, args, result, at FROM tool_events WHERE call_id = $1 ORDER BY at ASC, id ASC`,
      [id],
    ),
    pool.query(
      `SELECT id, customer, order_id, reason, summary, at FROM handoffs WHERE call_id = $1 ORDER BY at ASC, id ASC`,
      [id],
    ),
  ]);

  const turns = turnsRes.rows as TranscriptTurn[];
  const toolEvents = toolsRes.rows as ToolEvent[];
  const handoffs = handoffsRes.rows as HandoffCard[];
  const recordJson = JSON.stringify(call.record ?? {}, null, 2);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/history" className="text-xs text-[#4a4a4a] hover:text-[#050505] font-mono uppercase tracking-[0.12em]">
            ← Back to history
          </Link>
          <h1 className="mt-1 text-xl font-black tracking-tight text-[#050505] tabular-nums uppercase">
            {call.id}
          </h1>
          <p className="text-xs text-[#4a4a4a] font-mono">
            Started {new Date(call.started_at).toLocaleString()}
            {call.record?.resolution_status ? ` · ${call.record.resolution_status}` : ""}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-5 items-start">
        <div className="space-y-5">
          <section className="border border-[#050505] bg-[#ffffff] p-5">
            <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#4a4a4a]">
              Transcript
            </h2>
            {turns.length === 0 ? (
              <p className="mt-3 text-xs text-[#4a4a4a] font-mono">No turns recorded for this call.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {turns.map((turn, idx) => (
                  <div
                    key={turn.id ?? idx}
                    className="border border-[#050505] bg-[#f4f4f0] px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#4a4a4a] font-mono">
                      <span className="font-bold text-[#050505] uppercase">
                        {turn.role === "user" ? "Caller" : "Aria"}
                      </span>
                      <span className="tabular-nums">
                        {new Date(turn.at).toLocaleTimeString()}
                        {turn.role === "assistant" && turn.latency_ms !== null
                          ? ` · ${(turn.latency_ms / 1000).toFixed(2)} s`
                          : ""}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#050505]">{turn.text}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="border border-[#050505] bg-[#ffffff] p-5">
            <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#4a4a4a]">
              Tool Events
            </h2>
            {toolEvents.length === 0 ? (
              <p className="mt-3 text-xs text-[#4a4a4a] font-mono">No tools were called.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {toolEvents.map((ev, idx) => (
                  <div
                    key={ev.id ?? idx}
                    className="border border-[#050505] bg-[#f4f4f0] p-3 text-xs space-y-1.5"
                  >
                    <div className="font-bold text-[#050505] font-mono uppercase">{ev.name}</div>
                    <pre className="overflow-x-auto text-[11px] text-[#4a4a4a] font-mono">
                      {JSON.stringify({ args: ev.args, result: ev.result }, null, 2)}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <ScoreCard score={call.score} />

          {handoffs.length > 0 && (
            <section className="border border-[#050505] bg-[#f4f4f0] p-5 space-y-2 text-xs">
              <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#4a4a4a]">
                Handoff Card
              </h2>
              {handoffs.map((h, idx) => (
                <div key={idx} className="space-y-1 font-mono">
                  <div>
                    <span className="font-bold">Reason:</span> {h.reason}
                  </div>
                  <div>
                    <span className="font-bold">Customer:</span>{" "}
                    {h.customer || "Unverified caller"}
                  </div>
                  {h.order_id && (
                    <div>
                      <span className="font-bold">Order:</span> {h.order_id}
                    </div>
                  )}
                  <div className="text-[#4a4a4a]">{h.summary}</div>
                </div>
              ))}
            </section>
          )}

          <section className="border border-[#050505] bg-[#ffffff] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#4a4a4a]">
                JSON Record
              </h2>
              <CopyButton text={recordJson} />
            </div>
            <pre className="mt-3 bg-[#f4f4f0] border border-[#050505] p-3 text-[11px] overflow-x-auto text-[#050505] font-mono">
              {recordJson}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}