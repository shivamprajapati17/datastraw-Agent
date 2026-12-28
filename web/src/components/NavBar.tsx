"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavBar() {
  const pathname = usePathname();
  const isHistory = pathname.startsWith("/history");

  return (
    <header className="sticky top-0 z-20 bg-[#f4f4f0] border-b-2 border-[#050505]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="h-3 w-3 bg-[#e61919] border border-[#050505]" aria-hidden="true" />
          <span className="font-black tracking-tight text-[#050505] uppercase text-sm">
            Aura Skincare
          </span>
          <span className="text-[#4a4a4a]">/</span>
          <span className="text-xs uppercase tracking-[0.12em] text-[#4a4a4a] font-mono">
            Aria
          </span>
        </Link>

        <nav className="flex items-center gap-0 border border-[#050505]" aria-label="Primary">
          <Link
            href="/"
            className={`px-4 py-1.5 text-xs font-mono uppercase tracking-[0.12em] transition-colors ${
              !isHistory
                ? "bg-[#050505] text-[#f4f4f0]"
                : "bg-[#f4f4f0] text-[#050505] hover:bg-[#eae8e3]"
            }`}
          >
            Call
          </Link>
          <Link
            href="/history"
            className={`px-4 py-1.5 text-xs font-mono uppercase tracking-[0.12em] border-l border-[#050505] transition-colors ${
              isHistory
                ? "bg-[#050505] text-[#f4f4f0]"
                : "bg-[#f4f4f0] text-[#050505] hover:bg-[#eae8e3]"
            }`}
          >
            History
          </Link>
        </nav>
      </div>
    </header>
  );
}