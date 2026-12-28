# Decisions

## Who uses Aria

Aria is for Aura Skincare customers who need quick order help and for support managers who want to inspect calls, transcripts, and quality scores. It is primarily a Chrome demo, with customers starting calls and managers viewing call history.

## Three choices

1. **I kept policy enforcement in Python and SQL, not only in the model prompt.**
   Order cancellation requires verification, a processing order, a separate confirmation turn, and an atomic database update. I rejected a prompt-only cancellation flow because the model could hallucinate or act before the caller confirmed.

2. **I used LiveKit for real-time WebRTC and Sarvam for STT, conversation, and TTS.**
   This keeps audio, agent dispatch, and speech providers separable. I rejected a fully browser-only speech API because it would expose provider credentials and would not reliably support the agent worker, live settings, and call events.

3. **I made completed calls become searchable, scored records.**
   The database stores turns, tool events, handoffs, and a deterministic quality result. I rejected a UI-only transcript because it would disappear after refresh and could not support reproducible review.

## One AI mistake I caught

The first implementation direction could have trusted a voice model to decide whether a caller clearly said yes. I caught this through the two-step cancellation policy and tests: the model can rephrase or misunderstand short replies. I moved confirmation recognition into a separate, tested rule and required the pending turn to belong to the same order and happen after the confirmation request.

## What breaks first at 50 simultaneous calls

The current in-memory rate limiter and database pool are the first bottlenecks. They are process-local and the web app allows a small pool, while LiveKit, the agent worker, and Sarvam will also hit provider quotas. A deployable fix would be Redis-based rate limiting, a larger managed database pool, horizontal agent scaling, and provider load or credit monitoring.
