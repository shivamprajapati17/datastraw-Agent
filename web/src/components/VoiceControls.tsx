"use client";

import { useState } from "react";
import {
  ALLOWED_LANGUAGES,
  ALLOWED_LENGTHS,
  ALLOWED_TONES,
  ALLOWED_VOICES,
  DEFAULT_SETTINGS,
  MAX_INSTRUCTIONS_CHARS,
  SPEED_MAX,
  SPEED_MIN,
  VOICE_LABELS,
} from "@/lib/settings";
import type { VoiceId, VoiceSettings } from "@/lib/types";

interface VoiceControlsProps {
  settings: VoiceSettings;
  onChange: (next: VoiceSettings) => void;
  onReset: () => void;
}

const LANGUAGE_LABELS: Record<VoiceSettings["language"], string> = {
  auto: "Auto (match caller)",
  en: "English",
  hi: "Hindi",
  hinglish: "Hinglish",
};

const fieldClass =
  "w-full border border-[#050505] bg-[#ffffff] px-3 py-2 text-sm text-[#050505] focus:outline-none focus:ring-2 focus:ring-[#e61919]/40";

export function VoiceControls({ settings, onChange, onReset }: VoiceControlsProps) {
  const [previewing, setPreviewing] = useState<VoiceId | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  async function playPreview(voice: VoiceId) {
    setPreviewError(null);
    setPreviewing(voice);
    try {
      const resp = await fetch("/api/voice-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, voice }),
      });
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Preview failed");
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Could not play voice preview");
    } finally {
      setPreviewing(null);
    }
  }

  const isDefault = JSON.stringify(settings) === JSON.stringify(DEFAULT_SETTINGS);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between text-xs mb-1.5">
          <label htmlFor="speed-slider" className="font-mono uppercase tracking-[0.12em] text-[#050505]">
            Speed
          </label>
          <span className="tabular-nums text-[#4a4a4a] font-mono">{settings.speed.toFixed(2)}x</span>
        </div>
        <input
          id="speed-slider"
          type="range"
          min={SPEED_MIN}
          max={SPEED_MAX}
          step={0.05}
          value={settings.speed}
          onChange={(e) => onChange({ ...settings, speed: Number(e.target.value) })}
          className="w-full accent-[#e61919] cursor-pointer"
        />
        <div className="flex justify-between text-[11px] text-[#4a4a4a] mt-0.5 font-mono">
          <span>0.7x</span>
          <span>1.0x</span>
          <span>1.3x</span>
        </div>
      </div>

      <div>
        <label htmlFor="tone-select" className="block text-xs font-mono uppercase tracking-[0.12em] text-[#050505] mb-1.5">
          Tone
        </label>
        <select
          id="tone-select"
          value={settings.tone}
          onChange={(e) => onChange({ ...settings, tone: e.target.value as VoiceSettings["tone"] })}
          className={fieldClass}
        >
          {ALLOWED_TONES.map((tone) => (
            <option key={tone} value={tone}>
              {tone}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="text-xs font-mono uppercase tracking-[0.12em] text-[#050505] mb-1.5">Voice</div>
        <div className="space-y-1.5">
          {ALLOWED_VOICES.map((voice) => (
            <div
              key={voice}
              className={`flex items-center justify-between gap-2 border px-2.5 py-2 transition-colors ${
                settings.voice === voice
                  ? "border-[#050505] bg-[#e61919] text-[#ffffff]"
                  : "border-[#050505] bg-[#ffffff] text-[#050505]"
              }`}
            >
              <label className="flex items-center gap-2 text-xs cursor-pointer flex-1">
                <input
                  type="radio"
                  name="voice"
                  checked={settings.voice === voice}
                  onChange={() => onChange({ ...settings, voice })}
                  className="accent-[#e61919]"
                />
                <span className="font-mono">{VOICE_LABELS[voice]}</span>
              </label>
              <button
                type="button"
                onClick={() => playPreview(voice)}
                disabled={previewing !== null}
                aria-label={`Preview ${VOICE_LABELS[voice]}`}
                className="px-2 py-1 text-[11px] font-mono border border-[#050505] bg-[#ffffff] hover:bg-[#f4f4f0] disabled:opacity-50 cursor-pointer text-[#050505]"
              >
                {previewing === voice ? "..." : "PLAY"}
              </button>
            </div>
          ))}
        </div>
        {previewError && (
          <p className="mt-1.5 text-[11px] text-[#e61919]">{previewError}</p>
        )}
      </div>

      <div>
        <label htmlFor="language-select" className="block text-xs font-mono uppercase tracking-[0.12em] text-[#050505] mb-1.5">
          Language
        </label>
        <select
          id="language-select"
          value={settings.language}
          onChange={(e) =>
            onChange({ ...settings, language: e.target.value as VoiceSettings["language"] })
          }
          className={fieldClass}
        >
          {ALLOWED_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {LANGUAGE_LABELS[lang]}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="text-xs font-mono uppercase tracking-[0.12em] text-[#050505] mb-1.5">Reply length</div>
        <div className="grid grid-cols-2 border border-[#050505]">
          {ALLOWED_LENGTHS.map((len) => (
            <button
              key={len}
              type="button"
              onClick={() => onChange({ ...settings, reply_length: len })}
              className={`py-1.5 text-xs font-mono uppercase tracking-[0.12em] transition-colors cursor-pointer border-r last:border-r-0 border-[#050505] ${
                settings.reply_length === len
                  ? "bg-[#050505] text-[#f4f4f0]"
                  : "bg-[#ffffff] text-[#050505] hover:bg-[#eae8e3]"
              }`}
            >
              {len}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-xs mb-1.5">
          <label htmlFor="custom-instructions" className="font-mono uppercase tracking-[0.12em] text-[#050505]">
            Custom instructions
          </label>
          <span className="tabular-nums text-[#4a4a4a] font-mono">
            {settings.instructions.length}/{MAX_INSTRUCTIONS_CHARS}
          </span>
        </div>
        <textarea
          id="custom-instructions"
          rows={3}
          maxLength={MAX_INSTRUCTIONS_CHARS}
          value={settings.instructions}
          onChange={(e) => onChange({ ...settings, instructions: e.target.value })}
          placeholder="e.g. Mention 10% off on Vitamin C Serum"
          className="w-full border border-[#050505] bg-[#ffffff] px-3 py-2 text-xs text-[#050505] placeholder:text-[#8a8a8a] focus:outline-none focus:ring-2 focus:ring-[#e61919]/40 resize-none font-mono"
        />
        <p className="mt-1 text-[11px] text-[#4a4a4a] font-mono">
          Cannot override refunds, verification, or cancellation rules.
        </p>
      </div>

      <button
        type="button"
        onClick={onReset}
        disabled={isDefault}
        className="w-full py-2 text-xs font-mono uppercase tracking-[0.12em] border border-[#050505] bg-[#ffffff] hover:bg-[#eae8e3] disabled:opacity-45 text-[#050505] transition-colors cursor-pointer"
      >
        Reset defaults
      </button>
    </div>
  );
}