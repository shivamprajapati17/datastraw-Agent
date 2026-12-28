# Auth and access flow

The brief says customers must not log in. An evaluator must also reach the manager controls with one link. So there are **no user accounts**. There are three separate things to get right.

## 1. Caller verification (inside the call)
```mermaid
sequenceDiagram
  participant C as Caller
  participant A as Aria
  participant T as Tool (code)
  C->>A: Where is my order?
  A->>C: Order ID and last 4 digits?
  C->>A: 101, 4321
  A->>T: get_order_details
  T-->>A: verified + details (or NOT_VERIFIED)
  A->>C: Answer, or ask again
```
- Verification lives in the agent's session memory, per order, for this call only.
- Asking about a different order needs that order's digits.
- The LLM cannot set `verified`; only the tool can.
- Wrong ID and wrong digits look identical to the caller.
- After 3 failures, offer a human.

## 2. Browser to LiveKit
1. Browser calls `POST /api/token` with its settings.
2. Server validates and clamps them, creates a random room and identity.
3. Server returns a token for that room only, valid 10 minutes.
4. Browser connects; the agent is dispatched to the room.

## 3. Secrets and abuse limits
| Secret | Where |
|---|---|
| LIVEKIT_URL | Web env, agent env |
| LIVEKIT_API_KEY / SECRET | Web env, agent env (LiveKit Cloud injects these) |
| SARVAM_API_KEY | Agent env; web server env for preview |
| DATABASE_URL | Both, server side only |

Never prefix a secret with `NEXT_PUBLIC_`.

Limits to protect free credits: 5-minute maximum call, token route rate-limited per IP, preview text fixed on the server, preview audio cached.

## Known trade-offs (put these in the README)
- History and Reset are public. Acceptable for mock data; production needs manager login with roles.
- Demo orders are shared, so two evaluators can affect each other. Reset restores them.
- Order ID plus 4 digits is weak identity. Production would add an OTP.
