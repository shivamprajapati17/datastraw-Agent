"""Validated voice and prompt settings for Aria."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

ALLOWED_TONES = ("Friendly", "Formal", "Empathetic")
ALLOWED_VOICES = ("ritu_hi_customer", "simran_enhi_customer")
ALLOWED_LANGUAGES = ("auto", "en", "hi", "hinglish")
ALLOWED_LENGTHS = ("Short", "Detailed")

SPEED_MIN = 0.7
SPEED_MAX = 1.3
MAX_INSTRUCTIONS_CHARS = 500


@dataclass(frozen=True)
class VoiceSettings:
    speed: float = 1.0
    tone: str = "Friendly"
    voice: str = "ritu_hi_customer"
    language: str = "auto"
    reply_length: str = "Short"
    instructions: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def parse_settings(raw: dict[str, Any] | None) -> VoiceSettings:
    """Validate and clamp incoming settings so invalid client input never breaks Aria."""
    if not isinstance(raw, dict):
        return VoiceSettings()

    try:
        speed = float(raw.get("speed", 1.0))
    except (TypeError, ValueError):
        speed = 1.0
    speed = round(max(SPEED_MIN, min(SPEED_MAX, speed)), 2)

    tone = raw.get("tone", "Friendly")
    if tone not in ALLOWED_TONES:
        tone = "Friendly"

    voice = raw.get("voice", "ritu_hi_customer")
    if voice not in ALLOWED_VOICES:
        voice = "ritu_hi_customer"

    language = raw.get("language", "auto")
    if language not in ALLOWED_LANGUAGES:
        language = "auto"

    reply_length = raw.get("reply_length", "Short")
    if reply_length not in ALLOWED_LENGTHS:
        reply_length = "Short"

    instructions = raw.get("instructions", "")
    if not isinstance(instructions, str):
        instructions = ""
    instructions = instructions.strip()[:MAX_INSTRUCTIONS_CHARS]

    return VoiceSettings(
        speed=speed,
        tone=tone,
        voice=voice,
        language=language,
        reply_length=reply_length,
        instructions=instructions,
    )
