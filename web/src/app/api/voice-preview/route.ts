import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { sanitizeSettings } from "@/lib/settings";

export const runtime = "nodejs";

// Preview text is fixed on the server to protect Sarvam TTS credits.
const PREVIEW_TEXT = "Hi, this is Aria from Aura Skincare. How can I help you today?";
const SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech";

// Simple in-memory cache keyed by voice + speed + target language.
const audioCache = new Map<string, string>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkRateLimit(`preview:${ip}`, 20, 60_000)) {
    return NextResponse.json({ error: "Preview rate limit reached. Try again shortly." }, { status: 429 });
  }

  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "SARVAM_API_KEY is not configured on the server." }, { status: 500 });
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const settings = sanitizeSettings(body);
  const targetLanguage = settings.language === "en" ? "en-IN" : "hi-IN";
  const cacheKey = `${settings.voice}:${settings.speed}:${targetLanguage}`;

  let base64Audio = audioCache.get(cacheKey);
  if (!base64Audio) {
    const resp = await fetch(SARVAM_TTS_URL, {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: [PREVIEW_TEXT],
        target_language_code: targetLanguage,
        speaker: settings.voice,
        pace: settings.speed,
        model: "bulbul:v4-flash",
      }),
      signal: AbortSignal.timeout(10_000),
    });

    if (!resp.ok) {
      const text = await resp.text();
      return NextResponse.json(
        { error: `Sarvam TTS error (${resp.status}): ${text.slice(0, 180)}` },
        { status: 502 },
      );
    }

    const data = (await resp.json()) as { audios?: string[] };
    base64Audio = data.audios?.[0];
    if (!base64Audio) {
      return NextResponse.json({ error: "No audio returned by Sarvam TTS." }, { status: 502 });
    }
    if (audioCache.size >= 40) {
      const oldestKey = audioCache.keys().next().value;
      if (oldestKey) audioCache.delete(oldestKey);
    }
    audioCache.set(cacheKey, base64Audio);
  }

  const audioBuffer = Buffer.from(base64Audio, "base64");
  return new NextResponse(audioBuffer, {
    status: 200,
    headers: {
      "Content-Type": "audio/wav",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
