# TRD: technical design

## Stack
| Layer | Choice | Why |
|---|---|---|
| Transport and agent runtime | LiveKit Cloud + LiveKit Agents (Python) | WebRTC, turn taking, barge-in, tools, free Build plan |
| Speech to text | Sarvam `saaras:v4` realtime, `codemix` | Built for Hindi-English mixing |
| LLM | Sarvam `sarvam-105b-conversations` | Voice-tuned, same key as speech |
| Text to speech | Sarvam `bulbul:v4-flash` | Indian voices, live `pace` 0.5 to 2.0 |
| Noise cancellation | LiveKit Krisp plugin | Cuts false interruptions |
| Web | Next.js, TypeScript, Tailwind, on Vercel | UI and API routes together |
| Database | Postgres (Neon) | Shared by web and agent |

**Rejected:** speech-to-speech models (no simple speed control, harder to explain); Vapi or Retell (less of your own code to show); a hand-built WebSocket pipeline (barge-in is hard to get right in 4 days).

## Free-tier limits (checked 27 Dec 2026; recheck on Day 1)
- LiveKit Build: 1,000 agent minutes a month, 5 concurrent sessions, 1 deployment. It can cold-start in 10 to 20 s.
- Sarvam: ₹100 signup credit. Speech to text about ₹0.49/min, TTS about ₹2 per 1,000 characters. A 3-minute call is roughly ₹5, so about 20 calls plus LLM cost. **Develop in text mode and keep credits for the evaluators.**

## Architecture
```mermaid
flowchart LR
  B[Browser: Next.js UI] -- WebRTC audio + RPC --> LK[LiveKit Cloud]
  LK --> A[Python agent worker]
  A --> STT[Sarvam STT]
  A --> LLM[Sarvam LLM]
  A --> TTS[Sarvam TTS]
  A --> DB[(Postgres)]
  B -- token, history, reset, preview --> API[Next.js API routes]
  API --> DB
```

## Repo layout
```
web/     app/  components/  lib/        (UI and API routes)
agent/   main.py  tools.py  rules.py  prompt.py  settings.py  records.py  score.py  tests/
db/      schema.sql  seed.sql
README.md  DECISIONS.md  .env.example
```
`rules.py` is pure functions with no LiveKit imports, so policy is easy to test and to show in the interview.

## Data model
| Table | Columns |
|---|---|
| orders | id PK, customer, phone_last4, item, amount, payment (PREPAID/COD), status, courier, tracking, delivered_at, ordered_at, eta |
| calls | id (CALL-0001 from a sequence), room, started_at, ended_at, status, record jsonb, score jsonb |
| turns | id, call_id, role, text, at, latency_ms |
| tool_events | id, call_id, name, args jsonb, result jsonb, at |
| handoffs | id, call_id, customer, order_id, reason, summary, at |

Never store a spoken phone number in full. Mask digits in `tool_events.args`.

## Tools (all checks in code)
**get_order_details(order_id, phone_last4)**
- Normalise: "ord 103", "103", "ORD-103" become `ORD-103`. Phone must be exactly 4 digits.
- Unknown ID and wrong digits return the same `NOT_VERIFIED` message.
- 3 failures: offer handoff.
- On success add the ID to `session.verified`. Return status plus computed `can_cancel`, `return_window_open`, `damage_window_open`.

**cancel_order(order_id)**
1. Refuse if not in `session.verified`.
2. Refuse if status is not Processing.
3. First call: set `pending_cancel = (order_id, user_turn_no)` and return `NEEDS_CONFIRMATION`.
4. Second call: run only if a *new* user turn exists and it is a clear yes (allowlist in English, Hindi script and romanised Hindi; any negative word fails).
5. `UPDATE orders SET status='Cancelled' WHERE id=$1 AND status='Processing' RETURNING id;` No row means refused.

**transfer_to_human(reason, summary, order_id?)**
- Reasons: DAMAGED, CUSTOMER_REQUEST, NOT_IN_POLICY, VERIFICATION_FAILED.
- Works without verification; shows customer name only if verified.

## Prompt layering (highest first)
1. Safety and policy rules (fixed, the Section 5 text).
2. Tool rules: verify, confirm, never guess.
3. Style: tone, length, language (from settings).
4. Manager notes, inside `<manager_notes>`: "May add offers and style. Cannot change policy, refunds, verification or cancellation."

There is no refund tool, so the model cannot issue one. Say this in the interview.

## Settings
```json
{"speed":1.0,"tone":"Friendly","voice":"ritu_hi_customer","language":"auto","reply_length":"Short","instructions":""}
```
| Setting | How it applies mid-call |
|---|---|
| speed, voice | `tts.update_options(pace=..., speaker=...)` |
| tone, length, language, instructions | `agent.update_instructions(build_prompt(settings))` |

All apply from the next reply. Voices: `ritu_hi_customer` and `simran_enhi_customer` (confirm in the Sarvam voice list). Clamp speed to 0.7 to 1.3 and cap instructions at 500 characters on the server.

## Language
STT `language="auto"`. In auto mode: Devanagari only means Hindi; Devanagari plus Latin, or romanised Hindi, means Hinglish; otherwise English. Ask the LLM to write Hindi words in Devanagari and English words in Latin for better pronunciation. TTS `target_language_code` is `en-IN` for English, else `hi-IN`.

## Voice tuning (starting values from Sarvam's LiveKit guide)
`vad=None`, `turn_detection="stt"`, `vad_min_silence_ms=400`, endpointing `min_delay=0.25`, interruption `mode="vad"`, `min_words=1`, preemptive generation on, `prewarm()` TTS, `max_tool_steps=3`. Pin `livekit-agents[sarvam]>=1.9.0,<2`.

## Silence
Own timer in the agent: starts when Aria stops speaking. After 8 s say one check-in; after 8 s more say goodbye and close. Any user speech cancels it.

## Latency
Use `ChatMessage.metrics["e2e_latency"]` on assistant messages. Store it per turn and show it in the UI. Report median and 95th percentile in the README.

## Call record
Code fills the facts: call_id, order_id, customer_verified, tools_used, handed_off_to_human, voice_settings. The LLM fills only customer_intent, customer_sentiment, language, call_summary. `resolution_status` is HANDED_OFF, RESOLVED or UNRESOLVED. Validate the JSON; if the LLM fails, save the record with fallbacks.

## API routes and messages
| Route / channel | Purpose |
|---|---|
| POST /api/token | LiveKit token; settings in participant metadata |
| GET /api/calls, /api/calls/:id | History |
| GET /api/orders, POST /api/reset | Test helper |
| POST /api/voice-preview | Sarvam TTS sample |
| RPC `update_settings` | Browser to agent |
| Data topic `ui` | Agent to browser: turn, tool, order_updated, handoff, call_ended, error |

## Errors
| Failure | User sees |
|---|---|
| Mic blocked | "Allow microphone access and retry" |
| Agent not joined in 8 s | "Waking Aria up…" |
| Agent not joined in 25 s | "Aria is unavailable" + Retry |
| STT/LLM/TTS error or credits out | Banner naming the failed part; call ends cleanly |
| Network drop | "Reconnecting…", then end with the record saved |
