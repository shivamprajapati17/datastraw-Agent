import Link from "next/link";
import { getPool } from "@/lib/db";
import type { CallSummaryRow } from "@/lib/types";

export const dynamic = "force-dynamic";

async function getCalls(): Promise<{ calls: CallSummaryRow[]; error: string | null }> {
  try {
    const pool = getPool();
    const { rows } = await pool.query(
      `SELECT id, room, started_at, ended_at, status, record, score
       FROM calls
       ORDER BY started_at DESC
       LIMIT 100`,
    );
    return { calls: rows as CallSummaryRow[], error: null };
  } catch (err) {
    return {
      calls: [],
      error: err instanceof Error ? err.message : "Could not load call history.",
    };
  }
}

export default async function HistoryPage() {
  const { calls, error } = await getCalls();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black tracking-tight text-[#050505] uppercase">Call History</h1>
          <p className="text-sm text-[#4a4a4a] font-mono">
            Transcripts, tool events, JSON records, and quality scores.
          </p>
        </div>
        <Link
          href="/"
          className="px-3.5 py-2 text-xs font-mono uppercase tracking-[0.12em] border border-[#050505] bg-[#050505] hover:bg-[#e61919] text-[#f4f4f0] transition-colors"
        >
          New Call
        </Link>
      </div>

      {error && (
        <div className="border border-[#e61919] bg-[#fdeaea] px-4 py-3 text-sm text-[#e61919] font-mono">
          {error}
        </div>
      )}

      {!error && calls.length === 0 ? (
        <div className="border border-[#050505] bg-[#ffffff] p-12 text-center">
          <p className="text-sm font-bold text-[#050505] uppercase">No calls yet.</p>
          <p className="mt-1 text-xs text-[#4a4a4a] font-mono">Start one from the console.</p>
          <Link
            href="/"
            className="inline-block mt-4 px-3.5 py-2 text-xs font-mono uppercase tracking-[0.12em] border border-[#050505] bg-[#ffffff] hover:bg-[#eae8e3] text-[#050505]"
          >
            Go to console
          </Link>
        </div>
      ) : (
        <div className="border border-[#050505] bg-[#ffffff] overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b-2 border-[#050505] text-xs uppercase tracking-[0.12em] text-[#4a4a4a] font-mono">
                <th className="py-3 px-4 font-bold">Call</th>
                <th className="py-3 px-4 font-bold">Started</th>
                <th className="py-3 px-4 font-bold">Order</th>
                <th className="py-3 px-4 font-bold">Resolution</th>
                <th className="py-3 px-4 font-bold">Language</th>
                <th className="py-3 px-4 font-bold text-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {calls.map((call) => (
                <tr key={call.id} className="border-b border-[#050505] hover:bg-[#f4f4f0] transition-colors">
                  <td className="py-3 px-4 font-bold tabular-nums">
                    <Link
                      href={`/history/${call.id}`}
                      className="text-[#e61919] hover:underline font-mono"
                    >
                      {call.id}
                    </Link>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#4a4a4a] whitespace-nowrap font-mono">
                    {new Date(call.started_at).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-xs tabular-nums text-[#050505] font-mono">
                    {call.record?.order_id || "—"}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#050505] font-mono">
                    {call.record?.resolution_status || call.status}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#4a4a4a] font-mono">
                    {call.record?.language || "—"}
                  </td>
                  <td className="py-3 px-4 text-xs font-bold tabular-nums text-right text-[#050505] font-mono">
                    {call.score ? `${call.score.total}/${call.score.max}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}