import type { CallScore } from "@/lib/types";

export function ScoreCard({ score }: { score: CallScore | null }) {
  if (!score) {
    return (
      <div className="border border-[#050505] bg-[#ffffff] p-5">
        <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#4a4a4a]">
          Quality Score
        </h2>
        <p className="mt-2 text-sm text-[#4a4a4a] font-mono">Score not available for this call.</p>
      </div>
    );
  }

  const toneClass =
    score.total >= 85
      ? "text-[#ffffff] bg-[#050505] border-[#050505]"
      : score.total >= 65
        ? "text-[#050505] bg-[#e61919] border-[#050505]"
        : "text-[#ffffff] bg-[#e61919] border-[#050505]";

  return (
    <div className="border border-[#050505] bg-[#ffffff] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-mono uppercase tracking-[0.12em] text-[#4a4a4a]">
          Call Quality Score
        </h2>
        <span className={`px-2.5 py-1 border text-sm font-bold font-mono ${toneClass}`}>
          {score.total} / {score.max}
        </span>
      </div>

      <div className="mt-4">
        {score.checks.map((check, idx) => (
          <div key={check.name} className={`py-3 ${idx !== 0 ? "border-t border-[#050505]" : ""}`}>
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-sm font-bold text-[#050505] uppercase">{check.name}</div>
              <div className="text-xs font-bold tabular-nums text-[#050505] font-mono">
                {check.score}/{check.max}
                <span className="ml-1.5 font-normal text-[#4a4a4a]">({check.source})</span>
              </div>
            </div>
            <p className="mt-1 text-xs text-[#4a4a4a] font-mono">{check.note}</p>
            {check.quote && (
              <blockquote className="mt-1.5 border-l-2 border-[#e61919] pl-2.5 text-xs italic text-[#4a4a4a] font-mono">
                &ldquo;{check.quote}&rdquo;
              </blockquote>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}