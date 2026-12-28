import type { LanguageMode, ReplyLength, Tone, VoiceId, VoiceSettings } from "./types";

export const ALLOWED_TONES: Tone[] = ["Friendly", "Formal", "Empathetic"];
export const ALLOWED_VOICES: VoiceId[] = ["ritu_hi_customer", "simran_enhi_customer"];
export const ALLOWED_LANGUAGES: LanguageMode[] = ["auto", "en", "hi", "hinglish"];
export const ALLOWED_LENGTHS: ReplyLength[] = ["Short", "Detailed"];

export const VOICE_LABELS: Record<VoiceId, string> = {
  ritu_hi_customer: "Ritu (Hindi / Hinglish)",
  simran_enhi_customer: "Simran (English / Hinglish)",
};

export const SPEED_MIN = 0.7;
export const SPEED_MAX = 1.3;
export const MAX_INSTRUCTIONS_CHARS = 500;
export const SETTINGS_STORAGE_KEY = "aria_voice_settings_v1";

export const DEFAULT_SETTINGS: VoiceSettings = {
  speed: 1.0,
  tone: "Friendly",
  voice: "ritu_hi_customer",
  language: "auto",
  reply_length: "Short",
  instructions: "",
};

/**
 * Clamp and validate settings on both client and server so bad values never reach LiveKit or Sarvam.
 */
export function sanitizeSettings(raw: unknown): VoiceSettings {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_SETTINGS };
  }
  const input = raw as Partial<Record<keyof VoiceSettings, unknown>>;

  const numSpeed = Number(input.speed);
  const speed = Number.isFinite(numSpeed)
    ? Math.round(Math.max(SPEED_MIN, Math.min(SPEED_MAX, numSpeed)) * 100) / 100
    : DEFAULT_SETTINGS.speed;

  const tone = ALLOWED_TONES.includes(input.tone as Tone)
    ? (input.tone as Tone)
    : DEFAULT_SETTINGS.tone;

  const voice = ALLOWED_VOICES.includes(input.voice as VoiceId)
    ? (input.voice as VoiceId)
    : DEFAULT_SETTINGS.voice;

  const language = ALLOWED_LANGUAGES.includes(input.language as LanguageMode)
    ? (input.language as LanguageMode)
    : DEFAULT_SETTINGS.language;

  const reply_length = ALLOWED_LENGTHS.includes(input.reply_length as ReplyLength)
    ? (input.reply_length as ReplyLength)
    : DEFAULT_SETTINGS.reply_length;

  const instructions =
    typeof input.instructions === "string"
      ? input.instructions.trim().slice(0, MAX_INSTRUCTIONS_CHARS)
      : "";

  return { speed, tone, voice, language, reply_length, instructions };
}
