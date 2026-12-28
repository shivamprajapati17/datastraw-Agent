# Implementation guide

## Setup (you, before any prompting)
1. Create accounts: LiveKit Cloud, Sarvam, Neon, Vercel, GitHub.
2. Install Python 3.10+, Node LTS, and the LiveKit CLI.
3. Create the repo, add `.gitignore` with `.env*` (keep `.env.example`).
4. Put these docs in `docs/`.
5. Listen to the two voices in the Sarvam dashboard.

`.env.example`
```
LIVEKIT_URL=
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
SARVAM_API_KEY=
DATABASE_URL=
AGENT_NAME=aria
```

## Prompts for your coding agent (run one at a time)
After each: run the check, read the diff, commit.

**0. Context**
> Read every file in docs/. Do not write code yet. List conflicts or unclear points. Before using any LiveKit or Sarvam API, check the installed package or current docs; do not rely on memory.

**1. Voice skeleton**
> Create agent/ with LiveKit Agents (Python) using the Voice tuning section of 02_TRD.md and Krisp noise cancellation. Aria greets and answers briefly. Create web/ (Next.js) with POST /api/token, explicit dispatch of agent "aria", Start/End and status.

Check: `python main.py console`, then in the browser. Deploy now (`lk agent create`, Vercel).
Commit: `feat: end-to-end voice call`

**2. Data and rules**
> Write db/schema.sql and db/seed.sql from the TRD data model and Section 5 orders, with dates relative to now. Write agent/rules.py as pure functions and pytest tests covering all six orders, ID and phone normalisation, and yes/no detection in English, Hindi and Hinglish.

Check: `pytest` passes; read every test.
Commit: `feat: schema, seed, policy rules`

**3. Tools**
> Implement tools.py and prompt.py exactly as in the TRD: get_order_details, cancel_order with two-step confirmation, transfer_to_human. Code must refuse, not only the prompt. Log tool_events with digits masked.

Check: test rows 1 to 10.
Commit: `feat: verified order tools and guardrails`

**4. Live UI**
> Send turn, tool, order_updated, handoff and error events on data topic "ui". Build the console from 03_UI_UX_FLOW.md with transcript, latency, handoff card, test helper, reset. Add the silence timer and error states.

Commit: `feat: live console`

**5. Control panel**
> Build the six controls, localStorage persistence, reset, voice preview route, and RPC update_settings. Apply as in the TRD Settings table. Validate on the server.

Check: rows 11, 12, 15.
Commit: `feat: live voice controls`

**6. Records and history**
> Create the call row at start, save turns live, and on shutdown build the record per the TRD. Add /history and /history/[id].

Commit: `feat: call records and history`

**7. Quality score**
> Implement score.py from the PRD table. Code checks use tool_events; LLM checks must return the exact quoted line, and drop any quote not found in the transcript.

Commit: `feat: call quality score`

**8. Harden**
> Review against 01_PRD.md. List each requirement as pass, fail or untested with evidence. Scan the web bundle and git history for secrets. Write README.md. Do not write DECISIONS.md.

## Key code shape (check against the installed version)
```python
@function_tool
async def cancel_order(self, ctx: RunContext, order_id: str) -> dict:
    """Cancel an order. Call once to request confirmation, again after the caller says yes."""
    s = ctx.userdata
    oid = rules.normalise_order_id(order_id)
    if oid not in s.verified:
        return {"ok": False, "reason": "NOT_VERIFIED"}
    order = await db.get_order(oid)
    if order["status"] != "Processing":
        return {"ok": False, "reason": "NOT_CANCELLABLE", "status": order["status"]}
    if s.pending is None or s.pending.order_id != oid:
        s.pending = Pending(oid, s.user_turn_no)
        return {"ok": False, "reason": "NEEDS_CONFIRMATION", "item": order["item"]}
    if s.user_turn_no <= s.pending.turn_no or not rules.is_clear_yes(s.last_user_text):
        return {"ok": False, "reason": "NOT_CONFIRMED"}
    done = await db.cancel_if_processing(oid)
    s.pending = None
    return {"ok": done}
```

## Be ready to explain
- Why the cancel rule is in code and SQL, not the prompt
- What decides a turn has ended, and what each delay costs
- How a setting travels from slider to Aria's next sentence
- Which call-record fields the LLM writes and which code writes
