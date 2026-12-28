"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copy JSON" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="px-2.5 py-1 text-xs font-mono uppercase tracking-[0.12em] border border-[#050505] bg-[#ffffff] hover:bg-[#e61919] hover:text-[#ffffff] text-[#050505] transition-colors cursor-pointer"
    >
      {copied ? "Copied" : label}
    </button>
  );
}