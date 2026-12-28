"""Pure business and policy rules for Aria (Aura Skincare).

No LiveKit, Sarvam, or database imports live here so every rule can be unit-tested
and read in isolation.
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any

RETURN_WINDOW_DAYS = 7
DAMAGE_WINDOW_HOURS = 48

# Exact 1-word and short-phrase confirmation allowlist.
# Checked only after confirming no negative word appears in the same utterance.
_YES_PHRASES = (
    "yes",
    "yeah",
    "yep",
    "yup",
    "sure",
    "ok",
    "okay",
    "confirm",
    "confirmed",
    "go ahead",
    "do it",
    "cancel it",
    "please cancel",
    "haan",
    "haan ji",
    "haanji",
    "han",
    "hanji",
    "ji haan",
    "theek hai",
    "thik hai",
    "kar do",
    "kardo",
    "kar dijiye",
    "bilkul",
    "हाँ",
    "हां",
    "हाँ जी",
    "हां जी",
    "जी हाँ",
    "ठीक है",
    "कर दो",
    "कर दीजिए",
    "बिल्कुल",
)

_NO_WORDS = (
    "no",
    "nope",
    "nah",
    "don't",
    "dont",
    "do not",
    "not",
    "wait",
    "stop",
    "cancel mat",
    "mat karo",
    "mat",
    "nahi",
    "nahin",
    "na",
    "ruko",
    "नहीं",
    "नही",
    "मत",
    "रुको",
    "ना",
)

_WORD_TO_DIGIT: dict[str, str] = {
    "zero": "0", "oh": "0", "shunya": "0", "शून्य": "0",
    "one": "1", "ek": "1", "एक": "1",
    "two": "2", "do": "2", "दो": "2",
    "three": "3", "teen": "3", "तीन": "3",
    "four": "4", "char": "4", "chaar": "4", "चार": "4",
    "five": "5", "paanch": "5", "panch": "5", "पांच": "5", "पाँच": "5",
    "six": "6", "chhah": "6", "chhe": "6", "che": "6", "छह": "6",
    "seven": "7", "saat": "7", "sat": "7", "सात": "7",
    "eight": "8", "aath": "8", "ath": "8", "आठ": "8",
    "nine": "9", "nau": "9", "नौ": "9",
}

_ROMANISED_HINDI_MARKERS = {
    "kya", "mera", "meri", "mere", "hai", "hain", "nahi", "nahin", "haan",
    "karo", "kardo", "kar", "kaha", "kahan", "kab", "kaise", "kyun", "aur",
    "mujhe", "chahiye", "batao", "bataiye", "theek", "thik", "ji",
    "aaya", "aayega", "wapas", "gaya", "toh", "bhai", "dijiye", "ruko", "mat",
}

_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_LATIN_RE = re.compile(r"[A-Za-z]")


def normalise_order_id(raw: str | None) -> str | None:
    """Convert variants like 'ord 103', '103', or 'ORD-103' into 'ORD-103'."""
    if not raw:
        return None
    cleaned = raw.strip().upper()
    match = re.search(r"(?:ORD(?:ER)?[\s\-_]*)?(\d{1,6})\b", cleaned)
    if not match:
        return None
    return f"ORD-{match.group(1)}"


def normalise_phone_last4(raw: str | None) -> str | None:
    """Extract exactly 4 digits from raw input, accepting spoken English/Hindi number words."""
    if not raw:
        return None
    tokens = re.findall(r"[A-Za-z\u0900-\u097F]+|\d+", raw.lower())
    digits: list[str] = []
    for token in tokens:
        if token.isdigit():
            digits.extend(token)
        elif token in _WORD_TO_DIGIT:
            digits.append(_WORD_TO_DIGIT[token])
    result = "".join(digits)
    return result if len(result) == 4 else None


def is_clear_yes(text: str | None) -> bool:
    """Return True only for an unambiguous affirmative with no negative words present."""
    if not text:
        return False
    lowered = text.strip().lower()
    normalised = re.sub(r"[.,!?।\"'`]", " ", lowered)
    normalised = re.sub(r"\s+", " ", normalised).strip()
    if not normalised:
        return False

    padded = f" {normalised} "
    for neg in _NO_WORDS:
        if f" {neg} " in padded:
            return False

    for phrase in _YES_PHRASES:
        if normalised == phrase or f" {phrase} " in padded:
            return True
    return False


def _ensure_utc(dt: datetime | str | None) -> datetime | None:
    if dt is None:
        return None
    if isinstance(dt, str):
        parsed = datetime.fromisoformat(dt.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def compute_order_flags(order: dict[str, Any], now: datetime | None = None) -> dict[str, bool]:
    """Compute policy eligibility flags from order status and delivery timestamp."""
    current = _ensure_utc(now) or datetime.now(timezone.utc)
    status = order.get("status", "")
    delivered_at = _ensure_utc(order.get("delivered_at"))

    can_cancel = status == "Processing"
    return_window_open = False
    damage_window_open = False

    if status == "Delivered" and delivered_at is not None:
        age = current - delivered_at
        if age >= timedelta(0):
            return_window_open = age <= timedelta(days=RETURN_WINDOW_DAYS)
            damage_window_open = age <= timedelta(hours=DAMAGE_WINDOW_HOURS)

    return {
        "can_cancel": can_cancel,
        "return_window_open": return_window_open,
        "damage_window_open": damage_window_open,
    }


def mask_phone_args(args: dict[str, Any]) -> dict[str, Any]:
    """Return a copy of tool arguments with phone digits masked for storage."""
    masked = dict(args)
    for key in ("phone_last4", "phone", "digits"):
        if key in masked and masked[key]:
            masked[key] = "****"
    return masked


def detect_language(text: str | None) -> str:
    """Classify caller utterance as 'hi', 'hinglish', or 'en'."""
    if not text or not text.strip():
        return "en"
    has_devanagari = bool(_DEVANAGARI_RE.search(text))
    has_latin = bool(_LATIN_RE.search(text))

    if has_devanagari and has_latin:
        return "hinglish"
    if has_devanagari:
        return "hi"

    words = set(re.findall(r"[a-z]+", text.lower()))
    if words & _ROMANISED_HINDI_MARKERS:
        return "hinglish"
    return "en"


def tts_language_code(language: str) -> str:
    """Sarvam TTS target_language_code: 'en-IN' for English, else 'hi-IN'."""
    return "en-IN" if language == "en" else "hi-IN"


def verify_quote_in_transcript(quote: str | None, transcript_texts: list[str]) -> bool:
    """Ensure an LLM-cited quote literally appears in the call transcript."""
    if not quote or not quote.strip():
        return False
    needle = re.sub(r"\s+", " ", quote.strip().lower())
    if len(needle) < 4:
        return False
    for line in transcript_texts:
        haystack = re.sub(r"\s+", " ", (line or "").strip().lower())
        if needle in haystack:
            return True
    return False
