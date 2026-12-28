# Aria — Voice Support Agent for Aura Skincare

Aria is a browser-based voice customer support agent for Aura Skincare. Customers talk hands-free in English, Hindi, or Hinglish; support managers tune speed, tone, voice, language, reply length, and custom instructions live; every completed call produces a transcript, tool log, structured JSON record, and automated quality score.

## Architecture

```mermaid
flowchart LR
  B[Browser: Next.js UI] -- WebRTC audio + RPC --> LK[LiveKit Cloud]
  LK --> A[Python agent worker]
  A --> STT[Sarvam STT saaras:v4]
  A --> LLM[Sarvam LLM sarvam-105b-conversations]
  A --> TTS[Sarvam TTS bulbul:v4-flash]
  A --> DB[(Postgres / Neon)]
  B -- token, history, reset, preview --> API[Next.js API routes]
  API --> DB
```

## Repo layout

```
db/       schema.sql  seed.sql
agent/    main.py  tools.py  rules.py  prompt.py  settings.py  db.py  records.py  score.py  tests/
web/      src/app/  src/components/  src/lib/
```

## Key design choices

- **Policy in code, not just prompts:** `agent/rules.py` contains pure functions (zero LiveKit imports) for order ID normalisation, spoken phone digit parsing, multilingual yes/no confirmation, and policy windows. `cancel_order` requires a verified order, a `Processing` status, two separate turns (`NEEDS_CONFIRMATION` then a clear yes), and an atomic SQL `UPDATE orders SET status='Cancelled' WHERE id=$1 AND status='Processing'`.
- **No refund tool:** The agent cannot issue or approve refunds regardless of custom instructions.
- **Privacy by default:** Phone digits are masked (`****`) before writing `tool_events`. Unverified callers receive identical `NOT_VERIFIED` messages for unknown IDs and wrong digits.
- **Option C — Call Quality Score (0–100):** Scores each finished call using deterministic tool-log checks (45 marks: verification & two-step cancellation) plus LLM judge checks (55 marks: no invented policy/offer, required handoff, language/brevity) where any quoted line is verified against the actual transcript before displaying.

## Setup

### 1. Environment variables

Copy `.env.example` to `.env` (for the agent) and `web/.env.local` (for Next.js):

```
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
SARVAM_API_KEY=
DATABASE_URL=
AGENT_NAME=aria
```

### 2. Database (Postgres / Neon)

Run `db/schema.sql` and then `db/seed.sql` against your Postgres database. Delivery dates are stored relative to `NOW()` so reset keeps every policy window accurate.

### 3. Python agent worker

```bash
cd agent
python -m venv .venv
.venv\Scripts\activate      # Windows (source .venv/bin/activate on macOS/Linux)
pip install -r requirements.txt
pytest                      # run pure policy rule tests
python main.py dev          # connect worker to LiveKit Cloud
```

### 4. Web app (Next.js)

```bash
cd web
npm install
npm run dev
```

Open `http://localhost:3000`.

## Latency reporting

Each Aria reply stores `e2e_latency` in milliseconds on `turns.latency_ms` and displays it inline in the live transcript and `/history/[id]`. Median and p95 latency should be recorded here after live voice testing on your deployed LiveKit + Sarvam region.

## Known trade-offs & what is missing

- **Public demo access:** History and Reset endpoints have no login so evaluators can test from a single link; production requires manager authentication and roles.
- **Shared demo orders:** Concurrent evaluators share the same six mock orders; use **Reset demo data** to restore defaults.
- **Weak verification:** Order ID + last 4 phone digits is demo-level verification; production should add OTP verification.
- **Rate limits:** In-memory rate limiting protects free-tier credits per server instance; production should use a shared store (e.g. Redis).
- **Deployment:** `DECISIONS.md` documents the implementation choices and operational limits.
