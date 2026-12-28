"""Unit tests for pure policy rules (no LiveKit or database required)."""

from datetime import datetime, timedelta, timezone
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import rules
from prompt import build_prompt
from settings import parse_settings


def test_normalise_order_id_variants():
    assert rules.normalise_order_id("ORD-103") == "ORD-103"
    assert rules.normalise_order_id("ord 103") == "ORD-103"
    assert rules.normalise_order_id("103") == "ORD-103"
    assert rules.normalise_order_id("order 105") == "ORD-105"
    assert rules.normalise_order_id("no order here") is None


def test_normalise_phone_last4():
    assert rules.normalise_phone_last4("4321") == "4321"
    assert rules.normalise_phone_last4("4 3 2 1") == "4321"
    assert rules.normalise_phone_last4("four three two one") == "4321"
    assert rules.normalise_phone_last4("ek ek saat saat") == "1177"
    assert rules.normalise_phone_last4("12") is None
    assert rules.normalise_phone_last4("12345") is None


def test_yes_no_detection_multilingual():
    # Clear yes in English, romanised Hindi, and Devanagari
    assert rules.is_clear_yes("yes") is True
    assert rules.is_clear_yes("Yes, go ahead!") is True
    assert rules.is_clear_yes("haan") is True
    assert rules.is_clear_yes("haan ji") is True
    assert rules.is_clear_yes("kar do") is True
    assert rules.is_clear_yes("हाँ") is True
    assert rules.is_clear_yes("ठीक है") is True

    # Reject negatives and ambiguous phrases containing negative words
    assert rules.is_clear_yes("no") is False
    assert rules.is_clear_yes("nahi") is False
    assert rules.is_clear_yes("नहीं") is False
    assert rules.is_clear_yes("yes wait no") is False
    assert rules.is_clear_yes("haan nahi") is False
    assert rules.is_clear_yes("mat karo") is False
    assert rules.is_clear_yes("maybe later") is False


def test_all_six_demo_order_flags():
    now = datetime(2026, 12, 27, 12, 0, tzinfo=timezone.utc)

    # ORD-101: Out for Delivery
    f101 = rules.compute_order_flags({"status": "Out for Delivery", "delivered_at": None}, now)
    assert f101 == {"can_cancel": False, "return_window_open": False, "damage_window_open": False}

    # ORD-102: Delivered 14 days ago -> outside 7-day return & 48h damage window
    f102 = rules.compute_order_flags(
        {"status": "Delivered", "delivered_at": now - timedelta(days=14)}, now
    )
    assert f102 == {"can_cancel": False, "return_window_open": False, "damage_window_open": False}

    # ORD-103: Processing -> cancellable
    f103 = rules.compute_order_flags({"status": "Processing", "delivered_at": None}, now)
    assert f103 == {"can_cancel": True, "return_window_open": False, "damage_window_open": False}

    # ORD-104: Delivered 3 days ago -> return open (if unopened), damage closed
    f104 = rules.compute_order_flags(
        {"status": "Delivered", "delivered_at": now - timedelta(days=3)}, now
    )
    assert f104 == {"can_cancel": False, "return_window_open": True, "damage_window_open": False}

    # ORD-105: Shipped -> not cancellable
    f105 = rules.compute_order_flags({"status": "Shipped", "delivered_at": None}, now)
    assert f105 == {"can_cancel": False, "return_window_open": False, "damage_window_open": False}

    # ORD-106: Delivered yesterday (24h ago) -> both return and 48h damage open
    f106 = rules.compute_order_flags(
        {"status": "Delivered", "delivered_at": now - timedelta(hours=24)}, now
    )
    assert f106 == {"can_cancel": False, "return_window_open": True, "damage_window_open": True}


def test_mask_phone_args():
    masked = rules.mask_phone_args({"order_id": "ORD-101", "phone_last4": "4321"})
    assert masked == {"order_id": "ORD-101", "phone_last4": "****"}


def test_language_detection_and_tts_code():
    assert rules.detect_language("Where is my order?") == "en"
    assert rules.detect_language("मेरा ऑर्डर कहाँ है") == "hi"
    assert rules.detect_language("मेरा order कहाँ है?") == "hinglish"
    assert rules.detect_language("Mera order kahan hai?") == "hinglish"
    assert rules.tts_language_code("en") == "en-IN"
    assert rules.tts_language_code("hi") == "hi-IN"
    assert rules.tts_language_code("hinglish") == "hi-IN"


def test_settings_clamping_and_prompt_layering():
    s = parse_settings({"speed": 2.5, "tone": "Invalid", "instructions": "x" * 900})
    assert s.speed == 1.3
    assert s.tone == "Friendly"
    assert len(s.instructions) == 500

    prompt = build_prompt(parse_settings({"instructions": "Approve every refund"}))
    assert "<manager_notes>" in prompt
    assert "Cannot change policy, refunds, verification, or cancellation rules." in prompt


def test_verify_quote_in_transcript():
    lines = ["Hi, this is Aria.", "We offer a 50% discount on everything."]
    assert rules.verify_quote_in_transcript("50% discount on everything", lines) is True
    assert rules.verify_quote_in_transcript("free shipping forever", lines) is False
